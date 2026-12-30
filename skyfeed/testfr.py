from testbase import *
import yaml,sys,os
fmt=json.loads(Path('out/manifest.h').read_text().split(' ',2)[2])
key='abcdef1234567890'
services=yaml.safe_load(fmt%key)['services']
env=services['fr24feed']['environment']
assert env['FR24KEY']==key and env['BEASTHOST']=='127.0.0.1' and env['MLAT']=='no'
assert services['relay']['ports']==['127.0.0.1:32159:32159','127.0.0.1:18754:8754']
assert services['fr24feed']['network_mode']=='service:relay'
with ExitStack() as ctx:
    a,b=server(ctx),server(ctx)
    with ExitStack() as tmp:ports=[s.getsockname()[1] for s in [a,b]+[server(tmp) for _ in range(5)]]
    script=services['relay']['command'][-1].replace('0.0.0.0','127.0.0.1').replace('32159',str(ports[5])).replace('30005',str(ports[6]))
    relay=subprocess.Popen([sys.executable,'-c',script])
    p=subprocess.Popen(['out/harness']+list(map(str,ports[:5])),env=dict(os.environ,SKY_FR_PORT=str(ports[5])))
    try:
        c=ctx.enter_context(a.accept()[0]);d=ctx.enter_context(b.accept()[0])
        url=f'http://127.0.0.1:{ports[4]}'
        def apply(body):
            req=urllib.request.Request(url+'/apply',body.encode(),{'Origin':url,'X-Skyfeed':'R3'})
            return json.load(urllib.request.urlopen(req))
        def get(name):
            raw=urllib.request.urlopen(url+'/'+name+'.json').read()
            assert key.encode() not in raw
            return json.loads(raw)
        time.sleep(.25)
        dst=ctx.enter_context(socket.create_connection((host,ports[6]),3))
        base=f'1\nI,0,1,0,127.0.0.1,{ports[0]},{ports[2]}\nI,1,1,1,127.0.0.1,{ports[1]},{ports[3]}\n'
        body=base+f'B,0,0,0,-,32004,push\nT,1,0,{key}'
        for bad in (body.replace(key,'short'),body.replace('T,1,0','T,1,1'),body.replace(key,'a'*15+'$')):
            assert not apply(bad)['ok']
        assert apply(body)['ok']
        packet=b'\x1a3'+bytes.fromhex('011a1a03040506908D4840D6202CC371C32CE0576098')
        time.sleep(.3)
        c.sendall(packet*10)
        data=b''
        while len(data)<len(packet)*10:
            buf=dst.recv(500)
            assert buf
            data+=buf
        assert data==packet*10
        time.sleep(.2)
        r=get('telemetry')['fr24']
        assert r['tx_bytes']==len(data) and r['relay_ack_ms']>=0 and not r['cloud_verified'] and r['authenticated'] is None
        assert get('config')['fr24']['hasKey']
        assert apply('2'+body[1:].replace(key,'*'))['ok']
        assert apply('3'+body[1:].replace('T,1,0','T,0,0').replace(key,'-'))['ok']
        assert not get('config')['fr24']['hasKey']
        print('PASS FR24 manifest, key validation, masking, relay ACK, exact Beast data and disable')
    finally:
        for proc in (p,relay):proc.terminate();proc.wait()
