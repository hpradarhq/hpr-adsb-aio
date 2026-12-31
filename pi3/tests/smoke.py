"""Loopback only. No network outside localhost; run from package root."""
import os,socket,subprocess,sys,json,time,tempfile,urllib.request
from pathlib import Path
from contextlib import ExitStack,contextmanager
exe=Path(sys.argv[1] if len(sys.argv)>1 else "build/skyfeed").resolve()
host="127.0.0.1"
uid="12345678-1111-4111-8111-0123456789ab"
payload=bytes.fromhex('8D40621D58C382D690C8AC2863A7')
beast=b'\x1a3'+(bytes.fromhex('011a0304050690')+payload).replace(b'\x1a',b'\x1a\x1a')
def sbs(i):
    return f'MSG,3,1,1,{0xabc000+i:06X},1,2026/12/29,10:20:00.000,2026/12/29,10:20:00.000,,38000,,,52.25,3.93,,,0,0,0,0\r\n'.encode()
def port(s):return s.getsockname()[1]
def env(**kw):
    with socket.create_server((host,0)) as s:
        e={k:v for k,v in os.environ.items() if not k.startswith('SKY_') and k not in ('ADSBX_UUID','ULTRAFEEDER_CONFIG','READSB_NET_CONNECTOR')}
        e.update(SKY_PORT=str(port(s)),SKY_TARGET='',SKY_INPUTS='')
    e.update(kw)
    return e
def get(e,path):
    with urllib.request.urlopen('http://127.0.0.1:'+e['SKY_PORT']+'/'+path,timeout=2) as r:
        data=r.read()
        return json.loads(data) if path else data
@contextmanager
def run(e):
    p=subprocess.Popen([exe],env=e,stderr=subprocess.PIPE,stdout=subprocess.DEVNULL)
    try:yield p
    finally:
        p.terminate()
        try:logs=p.communicate(timeout=5)[1]
        except subprocess.TimeoutExpired:p.kill();logs=p.communicate()[1];raise
        assert uid.encode() not in logs
        if p.returncode not in (0,-15):raise RuntimeError(logs.decode()[-1500:])
def rss(p):
    return next(line.split()[1] for line in Path(f'/proc/{p.pid}/status').read_text().splitlines() if line.startswith('VmRSS:'))
def capture(s):
    s.settimeout(.2);data=b''
    try:
        while True:
            b=s.recv(65536)
            if not b:break
            data+=b
    except socket.timeout:pass
    return data
def network(mode):
    with ExitStack() as ctx:
        servers=[ctx.enter_context(socket.create_server((host,0))) for _ in range(4)]
        for s in servers:s.settimeout(4)
        x,y,t,u=[f'{host}:{port(s)}' for s in servers]
        e=env(SKY_MODE=mode,SKY_INPUTS=f'{x},beast_in;{y},sbs_in',SKY_TARGET=t,SKY_ADSBX=u,ADSBX_UUID=uid)
        with run(e) as p:
            a,b,s1,s2=[ctx.enter_context(s.accept()[0]) for s in servers]
            group=b''.join(sbs(i) for i in range(100))
            for i in range(250):
                a.sendall(beast*10)
                if i%10==0:b.sendall(group)
                time.sleep(.01)
            if mode=='lite':
                assert get(e,'')==Path('index.html').read_bytes()
                assert len(get(e,'stations.json'))==2
                aircraft=get(e,'aircraft.json')['aircraft']
                assert len(aircraft)==101,len(aircraft)
                assert 'clients' in get(e,'clients.json')
            else:
                with socket.socket() as sock:assert sock.connect_ex((host,int(e['SKY_PORT'])))!=0
            one,two=capture(s1),capture(s2)
            assert 0<one.count(payload)==two.count(payload)<2500
            assert uid.encode() not in one and b'\x1a\xe4'+uid.encode() in two
            print(mode,'RSS KiB',rss(p),'frames per output',one.count(payload),flush=True)
def replay():
    pulses='1010000101000000'+''.join('10' if bit=='1' else '01' for v in payload for bit in f'{v:08b}')
    samples=''.join(c*6 for c in pulses)
    burst=b''.join(bytes([127+20*samples[i:i+5].count('1'),127]) for i in range(0,len(samples),5))
    block=(burst.ljust(4800,b'\x7f'))*1000
    with tempfile.NamedTemporaryFile() as f:
        for i in range(6):f.write(block)
        f.flush()
        e=env(SKY_MODE='aio',SKY_IQ=f.name,SKY_TARGET='invalid.invalid:30004',ADSBX_UUID=uid)
        assert b'net-connector' not in subprocess.check_output([exe,'--check'],env=e)
        with run(e) as p:
            time.sleep(2.6)
            d=get(e,'aircraft.json')
            assert any(a['hex'].lower()=='40621d' for a in d['aircraft']),d
            print('IQ RSS KiB',rss(p),'messages',d['messages'])
for opts in [dict(SKY_MODE='bad'),dict(SKY_INPUTS='127.0.0.1:30003,sbs_in',SKY_TARGET='127.0.0.1:30004'),dict(SKY_MODE='aio',ADSBX_UUID='bad')]:
    assert subprocess.run([exe,'--check'],env=env(**opts),capture_output=True).returncode==2
assert b'--device-type=rtlsdr' in subprocess.check_output([exe,'--check'],env=env(SKY_MODE='aio'))
network('core')
network('lite')
replay()
print('PASS')
