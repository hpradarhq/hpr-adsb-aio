"""M1 end-to-end test. All sockets are loopback, all credentials synthetic."""
import concurrent.futures as cf
import contextlib, json, os, pathlib, socket, subprocess, sys, tempfile, time, urllib.request, uuid
exe=pathlib.Path(sys.argv[1] if len(sys.argv)>1 else "build/skyfeed").resolve()
local='127.0.0.1'
keys=[str(uuid.uuid4()) for _ in range(30)]
def check(**kwargs):
    return subprocess.run([exe,'--check'],env=kwargs,capture_output=True)
def config_tests():
    default=check()
    assert default.returncode==0 and b'_out' not in default.stdout
    common='127.0.0.1,30005,beast_in;127.0.0.1,30004,beast_reduce_out;'
    pair=common+"localhost,33001,beast_reduce_plus_out,uuid=@KEY;"
    x=check(READSB_NET_CONNECTOR=pair,KEY=keys[1])
    y=check(ULTRAFEEDER_CONFIG=';\n  '.join('adsb,'+s for s in pair.split(';') if s),KEY=keys[1])
    assert x.returncode==y.returncode==0 and x.stdout==y.stdout
    assert keys[1].encode() not in x.stdout
    for invalid in [
        dict(READSB_NET_CONNECTOR=pair),
        dict(ULTRAFEEDER_CONFIG='mlat,example.invalid,31090;'),
        dict(SKY_OUTPUTS='localhost:36500,beast_reduce_plus_out'),
        dict(SKY_LISTEN='beast_out:30005',SKY_INPUTS='localhost:30005,beast_in'),
        dict(SKY_INPUTS='localhost:30003,sbs_in',SKY_LISTEN='beast_out:30005'),
        dict(SKY_INPUTS='localhost:31005,beast_in;localhost:32005,raw_in',SKY_TARGET='x:30004'),
        dict(SKY_OUTPUTS='x:30004,beast_out;x:30004,sbs_out'),
        dict(SKY_OUTPUTS='x:30004,beast_out',SKY_TARGET='y:30004'),
        dict(SKY_OUTPUTS='bad:65536,beast_out'),
        dict(SKY_INPUTS='a:30003,sbs_in',SKY_TARGET='x:30004')]:
        assert check(**invalid).returncode==2,invalid
    print('configuration checks PASS',flush=True)
def frame(i):
    # Synthetic DF17, compute Mode-S parity over 88 data bits.
    value=bytearray.fromhex('8D40621D58C382D690C8AC')
    value[3]=0x40+i
    word=int.from_bytes(value,'big')<<24
    for shift in range(87,-1,-1):
        if word & (1<<(24+shift)): word^=0x1fff409<<shift
    body=bytes(value)+word.to_bytes(3,'big')
    return b'\x1a3'+(bytes.fromhex('01020304050690')+body).replace(b'\x1a',b'\x1a\x1a')
def wait_for(f,timeout=5):
    end=time.monotonic()+timeout
    while time.monotonic()<end:
        if f():return
        time.sleep(.08)
    raise AssertionError('timeout')
def network():
    with contextlib.ExitStack() as stack:
        def server():
            s=stack.enter_context(socket.create_server((local,0)))
            s.settimeout(6)
            return s
        def addr(s):return f'{local}:{s.getsockname()[1]}'
        src=[server() for _ in range(8)]
        dst=[server() for _ in keys]
        web,port=server(),server()
        base='http://'+addr(web)+'/'
        feed=port.getsockname()
        cfg=dict(SKY_INPUTS=';'.join(addr(s)+',beast_in' for s in src),
                 SKY_OUTPUTS=';'.join(f'{addr(s)},beast_reduce_plus_out,uuid=@K{i}' for i,s in enumerate(dst)),
                 SKY_MODE='lite',SKY_ALLOW_MIXED='1', SKY_PORT=str(web.getsockname()[1]),
                 SKY_LISTEN='beast_out:'+str(feed[1]))
        cfg.update({f'K{i}':k for i,k in enumerate(keys)})
        web.close();port.close()
        pre=check(**cfg)
        assert pre.returncode==0 and all(k.encode() not in pre.stdout for k in keys)
        def report():
            with urllib.request.urlopen(base+'routes.json',timeout=2) as r:
                buf=r.read()
                assert all(k.encode() not in buf for k in keys)
                return json.loads(buf)['routes']
        log=stack.enter_context(tempfile.TemporaryFile())
        p=subprocess.Popen([exe],env=cfg,stderr=log)
        def accept(s):
            c=stack.enter_context(s.accept()[0]);c.settimeout(.22);return c
        packets=[frame(i) for i in range(8)]
        def burst(n):
            for _ in range(n):
                for s,packet in zip(ins,packets):s.sendall(packet)
                time.sleep(.01)
        def collect(s):
            data=bytearray()
            while True:
                try:part=s.recv(32768)
                except socket.timeout:return bytes(data)
                if not part:return bytes(data)
                data.extend(part)
        try:
            ins=[accept(s) for s in src];outs=[accept(s) for s in dst]
            consumers=[stack.enter_context(socket.create_connection(feed,timeout=.22)) for _ in range(4)]
            wait_for(lambda:sum(r['connected'] for r in report())==38)
            time.sleep(.15)
            with cf.ThreadPoolExecutor(36) as pool:
                burst(100)
                data=list(pool.map(collect,outs+consumers))
                for i,b in enumerate(data):
                    assert [j for j,k in enumerate(keys) if k.encode() in b]==([i] if i<30 else [])
                    assert all(packet in b for packet in packets),(i,[b.count(packet) for packet in packets])
                    if i>=30:assert all(b.count(packet)==100 for packet in packets)
                print('8 sources x 30 BR+ sinks, 30 separate UUIDs; 4 Beast readers x 800 frames PASS',flush=True)
                measured=report()
                assert all(r['tx_bytes']>0 for r in measured if r['direction']=='out')
                assert all(r['rx_bytes']>0 for r in measured if r['direction']=='in')
                print('RSS sample',next(l for l in pathlib.Path(f'/proc/{p.pid}/status').read_text().splitlines() if l.startswith('VmRSS')),flush=True)
                # Listener remains up, so accept() in the test sees the reconnect.
                outs[0].shutdown(socket.SHUT_RDWR);outs[0].close()
                burst(55)
                assert all(any(pkt in b for pkt in packets) for b in pool.map(collect,outs[1:]))
                dst[0].settimeout(20)
                again=accept(dst[0]);burst(60)
                b=collect(again)
                assert keys[0].encode() in b and any(pkt in b for pkt in packets)
                after=report()[8:]
                assert after[0]['connections']>=2 and all(x['connections']==1 for x in after[1:])
                print('29 peers keep receiving, failed peer reconnects with original UUID PASS')
        finally:
            p.terminate()
            try:p.wait(5)
            except subprocess.TimeoutExpired:p.kill();p.wait()
            log.seek(0);logs=log.read()
            assert all(k.encode() not in logs for k in keys)
            if p.returncode not in (0,-15):raise RuntimeError(logs[-600:])
config_tests()
network()
