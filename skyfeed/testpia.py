# SPDX-License-Identifier: GPL-3.0-or-later
from testbase import *
import yaml,sys,os,select
uuid='12345678-1234-4567-89ab-0123456789ab'
key='abcdef1234567890'
def services(header,credential):
    manifest=json.loads(Path('out/'+header+'.h').read_text().split(' ',2)[2])%credential
    doc=yaml.safe_load(manifest)
    assert set(doc)=={'services'}
    return doc['services']
pa=services('piaware',uuid)
fr=services('manifest',key)
env=pa['piaware']['environment']
assert env['FEEDER_ID']==uuid and env['RECEIVER_TYPE']=='relay'
assert env['BEASTHOST']=='127.0.0.1' and env['BEASTPORT']=='32005'
assert env['ALLOW_MLAT']==env['MLAT_RESULTS']=='no'
assert pa['piaware']['network_mode']=='service:relay'
assert pa['relay']['ports']==['127.0.0.1:32158:32158']
assert key not in str(pa) and uuid not in str(fr)
with ExitStack() as ctx:
    a,b,native=server(ctx),server(ctx),server(ctx)
    with ExitStack() as tmp:
        ports=[s.getsockname()[1] for s in [a,b]+[server(tmp) for _ in range(7)]]
    def start(*args,**kw):
        p=ctx.enter_context(subprocess.Popen(*args,**kw))
        ctx.callback(p.terminate)
    for service,idx,source,dest in [(pa,5,'32158','32005'),(fr,7,'32159','30005')]:
        script=service['relay']['command'][-1].replace('0.0.0.0',host).replace(source,str(ports[idx])).replace(dest,str(ports[idx+1]))
        start([sys.executable,'-c',script])
    start(['out/harness']+list(map(str,ports[:5])),env=dict(os.environ,SKY_PA_PORT=str(ports[5]),SKY_FR_PORT=str(ports[7]),SKY_FA_PORT=str(native.getsockname()[1])))
    c=ctx.enter_context(a.accept()[0]);d=ctx.enter_context(b.accept()[0])
    url=f'http://127.0.0.1:{ports[4]}'
    def apply(body):
        req=urllib.request.Request(url+'/apply',body.encode(),{'Origin':url,'X-Skyfeed':'R3'})
        return json.load(urllib.request.urlopen(req))['ok']
    def get(name='telemetry'):
        raw=urllib.request.urlopen(url+'/'+name+'.json',timeout=3).read()
        assert key.encode() not in raw and uuid.encode() not in raw
        return json.loads(raw)
    time.sleep(.25)
    clients=[ctx.enter_context(socket.create_connection((host,ports[i]),3)) for i in (6,8)]
    body=f'1\nI,0,1,0,127.0.0.1,{ports[0]},{ports[2]}\nI,1,1,1,127.0.0.1,{ports[1]},{ports[3]}\nB,0,0,0,-,32004,push\nT,1,0,{key}\nF,1,0,{uuid},1'
    for invalid in (body[:-1]+'2',body+',1',body.replace('F,1,0','F,1,1'),body.replace(f',{ports[2]}\n',',32158\n')):
        assert not apply(invalid)
    assert apply(body) and get('config')['flightaware']['docker']==1
    time.sleep(.35)
    packet=b'\x1a3'+bytes.fromhex('011a1a03040506908D4840D6202CC371C32CE0576098')
    d.sendall(b'MSG,1,1,1,abcdef,1,,,,,WRONG\r\n')
    c.sendall(packet*10)
    for client in clients:
        assert client.recv(len(packet)*10,socket.MSG_WAITALL)==packet*10
    time.sleep(.2)
    stats=get()
    for name in ('flightaware','fr24'):
        r=stats[name]
        assert r['state']=='sending' and r['relay_ack_ms']>=0 and r['tx_bytes']==len(packet)*10,r
        assert r['authenticated'] is None and not r['cloud_verified']
    assert stats['flightaware']['protocol']=='piaware_docker' and not select.select([native],[],[],.1)[0]
    assert apply('2'+body[1:-1].replace(key,'*').replace(uuid,'*')+'0')
    ctx.enter_context(native.accept()[0])
    assert clients[0].recv(1)==b''
    c.sendall(packet)
    assert clients[1].recv(len(packet),socket.MSG_WAITALL)==packet
    assert get()['flightaware']['protocol']=='adept_2.2' and get()['fr24']['connections']==1
    print('PASS parallel PiAware and FR24 relays, exact Beast, SBS isolation, mode validation, masked IDs, native handover')
