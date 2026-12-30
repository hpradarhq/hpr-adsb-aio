from testbase import *
import os, tempfile,struct
with ExitStack() as ctx:
    a,b=server(ctx),server(ctx)
    with ExitStack() as tmp:ports=[s.getsockname()[1] for s in [a,b,server(tmp),server(tmp),server(tmp)]]
    url='http://127.0.0.1:%d'%ports[4]
    path=Path(ctx.enter_context(tempfile.TemporaryDirectory()))/'old.dat'
    old=struct.pack('<i33s20s20s20s3x',1,b'a'*32,b'',b'',b'')+struct.pack('<iii32sI',0,0,33755,b'rpiserver-ng.rb24.com',0x53330701)
    for i in range(8):
        old+=struct.pack('<iiii128s',1,i,ports[i],ports[i+2],b'127.0.0.1') if i<2 else bytes(144)
    old+=bytes(8*180)
    path.write_bytes(old)
    p=subprocess.Popen(['out/harness']+list(map(str,ports)),env=dict(os.environ,TESTCFG=str(path)))
    try:
        for s in [a,b]:ctx.enter_context(s.accept()[0])
        r=json.load(urllib.request.urlopen(url+'/config.json'))
        assert r['airnav']['hasKey'] and not r['flightaware']['on'] and path.read_bytes()==old
        print('PASS decrypted R7 config, AirNav key retained, new feeds off')
    finally:p.terminate();p.wait()
    prev=old[:144]+struct.pack('<I',0x53330801)+old[148:]+struct.pack('<ii37s3x',0,0,b'12345678-1234-4567-89ab-0123456789ab')
    path.write_bytes(prev)
    p=subprocess.Popen(['out/harness']+list(map(str,ports)),env=dict(os.environ,TESTCFG=str(path)))
    try:
        for s in [a,b]:ctx.enter_context(s.accept()[0])
        r=json.load(urllib.request.urlopen(url+'/config.json'))
        assert r['flightaware']['hasKey'] and r['airnav']['hasKey'] and not r['fr24']['on']
        print('PASS R8 config migration to R9')
    finally:p.terminate();p.wait()
    for pad,expected in [(bytes(3),0),(b'\x01xx',0),(b'\x01PA',1)]:
        profile=prev[:144]+struct.pack('<I',0x53330901)+prev[148:-3]+pad+bytes(48)
        path.write_bytes(profile)
        p=subprocess.Popen(['out/harness']+list(map(str,ports)),env=dict(os.environ,TESTCFG=str(path)))
        try:
            for s in [a,b]:ctx.enter_context(s.accept()[0])
            r=json.load(urllib.request.urlopen(url+'/config.json'))
            assert r['flightaware']['hasKey'] and r['flightaware']['docker']==expected and path.read_bytes()==profile
        finally:p.terminate();p.wait()
    print('PASS R9 profile retains Feeder ID, Docker requires explicit mode tag')
