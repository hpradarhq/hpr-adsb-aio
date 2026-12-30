from testbase import *
from urllib.error import HTTPError
import tempfile,os
with ExitStack() as ctx:
    src,sbs,tx1,tx2,tx3,remote=[server(ctx) for _ in range(6)]
    with ExitStack() as tmp:
        ports=[s.getsockname()[1] for s in [src,sbs,server(tmp),server(tmp),server(tmp),tx1,tx2,tx3,remote]]
    url='http://127.0.0.1:%d'%ports[4]
    def get(path='telemetry'):
        with urllib.request.urlopen(url+'/'+path+'.json',timeout=3) as r:return json.load(r)
    def post(data,origin=url):
        req=urllib.request.Request(url+'/apply',data.encode(),{'Origin':origin,'X-Skyfeed':'R3'})
        with urllib.request.urlopen(req,timeout=3) as r:return json.load(r)
    def read(sock,n):
        sock.settimeout(3);raw=b''
        while len(raw)<n:
            more=sock.recv(n-len(raw));assert more;raw+=more
        return raw
    env=dict(os.environ,TESTCFG=ctx.enter_context(tempfile.TemporaryDirectory())+'/config')
    def launch():
        return subprocess.Popen(['out/harness']+list(map(str,ports[:5])),env=env)
    p=launch()
    try:
        a=ctx.enter_context(src.accept()[0]);b=ctx.enter_context(sbs.accept()[0])
        config=get('config');assert len(config['outputs'])==2
        assert all(x['state']=='off' for x in get()['outputs'])
        uid='12345678-1234-4567-89ab-0123456789ab'
        def configdata(vers=1,uuid=uid):
            return f'''{vers}
I,0,1,0,127.0.0.1,{ports[0]},{ports[2]}
I,1,1,1,127.0.0.1,{ports[1]},{ports[3]}
O,0,1,0,localhost,{ports[5]},-
O,1,1,0,127.0.0.1,{ports[6]},{uuid}
O,2,1,1,127.0.0.1,{ports[7]},-
B,0,1,0,127.0.0.1,{ports[8]},push'''
        try:post(configdata(),'http://other');assert False
        except HTTPError as e:assert e.code==404
        assert post(configdata(uuid='bad'))['error']=='uuid'
        assert post(configdata().replace('B,0,1,0','B,0,1,1'))['error']=='beast'
        assert post(configdata().replace('B,0,1,0,127.0.0.1','B,0,1,0,0.0.0.0'))['error']=='lan'
        assert post(configdata())['ok']
        assert post(configdata())['error']=='stale'
        assert uid not in str(get('config'))+str(get())
        c,d,e=[ctx.enter_context(s.accept()[0]) for s in [tx1,tx2,tx3]]
        hello=b'\x1a\xe4'+uid.encode()+b'\x1aWO'+(b'\x1a1'+bytes(9))*5
        assert read(d,len(hello))==hello
        ping=b'\x1aP\x1a\x1a\x12\x1a\x1a'
        d.sendall(ping[:3]);time.sleep(.05);d.sendall(ping[3:])
        assert read(d,len(ping))==ping
        rb=ctx.enter_context(remote.accept()[0])
        assert get()['airnav']['direction']=='out' and not get()['airnav']['listening']
        time.sleep(.1)
        packet=b'\x1a3'+bytes.fromhex('011a1a03040506908D40621D58C382D690C8AC2863A7')
        a.sendall(b'\x1a3'+bytes.fromhex('ff004d4c4154')+bytes(15)+packet[:4]);time.sleep(.05);a.sendall(packet[4:]*1+packet*100)
        line=b'MSG,1,1,1,ABCDEF,1,,,,,SHORT\r\n'
        b.sendall(line)
        for sink in (c,d,rb):assert read(sink,len(packet)*101)==packet*101
        assert read(e,len(line))==line
        j=get();print(j['outputs'],j['airnav'])
        assert j['airnav']['tx_bytes']==len(packet)*101
        assert j['outputs'][1]['payload_bytes']==len(packet)*101 and j['outputs'][1]['pings']==1
        assert post(configdata(2,'*').replace('127.0.0.1,'+str(ports[6]),'localhost,'+str(ports[6])))['error']=='reenter'
        rb.close()
        remote.settimeout(6)
        rb2=ctx.enter_context(remote.accept()[0])
        time.sleep(.1);a.sendall(packet);assert read(rb2,len(packet))==packet
        assert read(c,len(packet))==packet and read(d,len(packet))==packet
        assert get()['airnav']['connections']==2
        assert post(configdata(2,'*').replace('O,0,1' ,'O,0,0'))['ok']
        assert c.recv(1)==b''
        d.close();tx2.settimeout(5);d2=ctx.enter_context(tx2.accept()[0])
        assert read(d2,len(hello))==hello
        p.terminate();p.wait();p=launch()
        d3=ctx.enter_context(tx2.accept()[0]);assert read(d3,len(hello))==hello
        assert get()['outputs'][0]['state']=='off'
        print('PASS routing, framing, UUID, ping, RBFeeder push, edits, persistence, reconnect')
    finally:p.terminate();p.wait()
