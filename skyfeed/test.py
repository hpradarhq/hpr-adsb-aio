import socket, subprocess, json, time, urllib.request
from contextlib import ExitStack
from pathlib import Path
host='127.0.0.1'
def server(ctx):
    s=ctx.enter_context(socket.create_server((host,0)));s.settimeout(3);return s
with ExitStack() as ctx:
    s1,s2=server(ctx),server(ctx)
    with ExitStack() as tmp:
        ports=[s.getsockname()[1] for s in [s1,s2,server(tmp),server(tmp),server(tmp)]]
    def get(path):
        with urllib.request.urlopen('http://127.0.0.1:%d/'%ports[4]+path,timeout=3) as r:
            data=r.read()
            return json.loads(data) if path else data
    p=subprocess.Popen(['out/harness']+list(map(str,ports)))
    try:
        a=ctx.enter_context(s1.accept()[0]);b=ctx.enter_context(s2.accept()[0])
        ca=ctx.enter_context(socket.create_connection((host,ports[2]),timeout=3))
        cb=ctx.enter_context(socket.create_connection((host,ports[3]),timeout=3))
        time.sleep(.1)
        assert all(x['state']=='waiting' and x['session_bytes']==0 for x in get('routes.json')['routes'])
        def pkt(m):return b'\x1a3'+bytes.fromhex('011a1a0304050690'+m)
        even=pkt('8D40621D58C382D690C8AC2863A7')
        odd=pkt('8D40621D58C386435CC412692AD6')
        call=pkt('8D4840D6202CC371C32CE0576098')
        velocity=pkt('8D485020994409940838175B284F')
        raw=odd+even+call+velocity+odd[:-1]+b'\x00'
        line=b'MSG,3,1,1,ABCDEF,1,2026/12/29,10:20:00.000,2026/12/29,10:20:00.000,TEST99,38000,403,180,20.85,106.7,,,0,0,0,0\r\n'
        for i in (raw[:4],raw[4:9],raw[9:]):a.sendall(i);time.sleep(.03)
        b.sendall(line[:39]);time.sleep(.04);b.sendall(line[39:])
        assert ca.makefile('rb').read(len(raw))==raw
        assert cb.makefile('rb').readline()==line
        assert get('')==Path('live/index.html').read_bytes()
        j=get('aircraft.json')
        print(j);ac={x['hex']:x for x in j['aircraft']}
        assert j['crc_errors']==1 and len(ac)==4
        assert ac['4840D6']['flight']=='KLM1023'
        assert abs(ac['40621D']['lat']-52.2572)<.001 and abs(ac['40621D']['lon']-3.91937)<.001
        assert ac['40621D']['alt_baro']==38000 and ac['ABCDEF']['flight']=='TEST99'
        assert abs(ac['485020']['gs']-159)<1
        assert len(get('clients.json')['clients'])==2
        assert len(get('stations.json'))==2
        assert len(get('routes.json')['listeners'])==2
        r=get('routes.json')
        x,y=r['routes']
        assert r['build']=='R9.1' and x['frames']==5 and x['decoded']==4 and x['crc_errors']==1
        assert x['session_bytes']==len(raw) and x['first_hex'].strip()==raw[:16].hex(' ').upper()
        assert y['state']=='decoded' and y['session_bytes']==len(line) and y['frames']==1
        b.sendall(b'MSG,1,1,1,abcdef,1,,,,,SHORT\r'+line.rstrip()+b',extra\n')
        time.sleep(.08)
        assert get('routes.json')['routes'][1]['frames']==3
        a.close()
        time.sleep(.12)
        x=get('routes.json')['routes'][0]
        assert x['state']=='retry' and x['last_event']=='eof'

        s1.settimeout(6);a2=ctx.enter_context(s1.accept()[0])
        time.sleep(.12)
        assert get('routes.json')['routes'][0]['connections']==2
        a2.sendall(b'*8D;')
        time.sleep(.1)
        x=get('routes.json')['routes'][0]
        assert x['state']=='bytes_only' and x['session_bytes']==4 and x['rx_bytes']==4+len(raw)
        a2.sendall(odd[:-1]+b'\0')
        time.sleep(.1)
        assert get('routes.json')['routes'][0]['state']=='frames_only'
        a2.sendall(odd)
        time.sleep(.1)
        assert get('routes.json')['routes'][0]['state']=='decoded'
        time.sleep(10.1)
        assert get('routes.json')['routes'][0]['state']=='idle'
        print('PASS')
    finally:p.terminate();p.wait()
