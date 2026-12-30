from testbase import *
import os,struct,tempfile
with ExitStack() as ctx:
    # R5 persisted layout, with local test ports replacing external destinations.
    src,sbs,hpr=[server(ctx) for i in range(3)]
    with ExitStack() as tmp:ports=[s.getsockname()[1] for s in [src,sbs,server(tmp),server(tmp),server(tmp)]]
    folder=Path(ctx.enter_context(tempfile.TemporaryDirectory()))
    path=folder/'r5.dat'
    legacy=struct.pack('<iii32sI',0,0,32004,b'',0x53330501)
    for i in range(8):
        legacy+=struct.pack('<iiii128s',1,i,ports[i],ports[i+2],b'127.0.0.1') if i<2 else bytes(144)
    legacy+=struct.pack('<iii128s37s3x',1,0,hpr.getsockname()[1],b'127.0.0.1',b'')+bytes(7*180)
    path.write_bytes(legacy)
    p=subprocess.Popen(['out/harness']+list(map(str,ports)),env=dict(os.environ,TESTCFG=str(path)))
    try:
        for s in [src,sbs,hpr]:ctx.enter_context(s.accept()[0])
        data=json.load(urllib.request.urlopen(f'http://127.0.0.1:{ports[4]}/config.json'))
        assert data['outputs'][0]['on'] and not data['airnav']['on'] and path.read_bytes()==legacy
        print('PASS R5 decrypted layout migration, two inputs, HPR output enabled, AirNav off, source unchanged')
    finally:p.terminate();p.wait()
