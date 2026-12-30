from testbase import *
import os,struct,select
def fields(b):
    it=iter(b)
    def var():
        v=shift=0
        while True:
            x=next(it);v|=(x&127)<<shift
            if x<128:return v
            shift+=7
    for t in it:
        assert t<128
        if t%8==0:v=var()
        elif t%8==2:v=bytes(next(it) for _ in range(var()))
        elif t%8==1:v=struct.unpack('<d',bytes(next(it) for _ in range(8)))[0]
        else:raise AssertionError(t)
        yield t>>3,v
def read(s,n):
    b=b''
    while len(b)<n:
        chunk=s.recv(n-len(b));assert chunk;b+=chunk
    return b
def frame(s,kind):
    assert read(s,2)==b'~#'
    n=int.from_bytes(read(s,2),'big')
    assert read(s,1)==bytes([kind])
    return list(fields(read(s,n-1)))
def pkt(m):return b'\x1a3'+bytes.fromhex('011a1a0304050690'+m)
with ExitStack() as ctx:
    a,b,cloud=server(ctx),server(ctx),server(ctx)
    with ExitStack() as tmp:ports=[s.getsockname()[1] for s in [a,b,server(tmp),server(tmp),server(tmp)]]
    url=f'http://127.0.0.1:{ports[4]}'
    p=subprocess.Popen(['out/harness']+list(map(str,ports)),env=dict(os.environ,SKY_MOCK_PORT=str(cloud.getsockname()[1])))
    try:
        src=ctx.enter_context(a.accept()[0]);sbs=ctx.enter_context(b.accept()[0])
        key='abcdef1234567890'*2
        def get(name='telemetry'):
            raw=urllib.request.urlopen(url+'/'+name+'.json').read()
            assert key.encode() not in raw
            return json.loads(raw)
        def apply(body):
            req=urllib.request.Request(url+'/apply',body.encode(),{'Origin':url,'X-Skyfeed':'R3'})
            return json.load(urllib.request.urlopen(req))
        def client():
            s=ctx.enter_context(cloud.accept()[0]);s.settimeout(4)
            h=dict(frame(s,1))
            assert h[1]==key.encode() and h[2]==6 and h[3]>20260000000000
            return s
        body=f'1\nI,0,1,0,127.0.0.1,{ports[0]},{ports[2]}\nI,1,1,1,127.0.0.1,{ports[1]},{ports[3]}\nB,0,1,0,rpiserver-ng.rb24.com,33755,push\nA,1,{key},,,'
        for bad in [body.replace(key,'abc'),body.replace('33755','33756'),body.replace('rpiserver-ng','example'),body.replace('B,0,1,0','B,0,1,1')]:
            assert not apply(bad)['ok']
        assert apply(body)['ok']
        conn=client()
        call=pkt('8D4840D6202CC371C32CE0576098')
        src.sendall(call)
        assert not select.select([conn],[],[],1.15)[0]
        assert get()['airnav']['state']=='auth'
        assert get('config')['airnav']['hasKey']
        conn.sendall(b'~#\x00\x03\x02\x08\x05')
        time.sleep(.2)
        assert get()['airnav']['state']=='rejected'
        assert apply('2'+body[1:].replace(key,'*').replace(',,,',',20,106,3'))['ok']
        conn=client()
        conn.sendall(b'~');time.sleep(.1)
        conn.sendall(b'#\x00\x03\x02\x08\x04~#\x00\x03\x08\x08\x01')
        time.sleep(.12)
        assert get()['airnav']['authenticated']
        src.sendall(call+pkt('8D40621D58C386435CC412692AD6')+pkt('8D40621D58C382D690C8AC2863A7')+pkt('8D485020994409940838175B284F'))
        time.sleep(.08)
        sbs.sendall(b'MSG,1,1,1,4840D6,1,,,,,WRONG,9999,10,20,11,22\r\n')
        data=[dict(fields(v)) for k,v in frame(conn,4) if k==1]
        byid={r[1]:r for r in data}
        assert byid[0x4840d6]=={1:0x4840d6,3:b'KLM1023'},data
        pos=byid[0x40621d]
        assert pos[4]==38000 and abs(pos[6]-52.2572)<.001 and abs(pos[7]-3.91937)<.001
        assert byid[0x485020][9]==159
        status=get()['airnav']
        assert status['reports_queued']==3 and not status['cloud_verified'] and status['tx_bytes']>0
        assert apply('3'+body[1:].replace('B,0,1','B,0,0').replace(key,'-'))['ok']
        assert not get('config')['airnav']['hasKey']
        print('PASS native mock: key, auth gate, rejection, fragmented reply, ignored control, flight fields, SBS isolation, redaction, clear')
    finally:p.terminate();p.wait()
