from testbase import *
from concurrent.futures import ThreadPoolExecutor
import gzip
with ExitStack() as ctx:
    a,b=server(ctx),server(ctx)
    with ExitStack() as tmp:ports=[s.getsockname()[1] for s in [a,b,server(tmp),server(tmp),server(tmp)]]
    p=subprocess.Popen(['out/harness']+list(map(str,ports)))
    try:
        c=ctx.enter_context(a.accept()[0]);d=ctx.enter_context(b.accept()[0])
        url='http://127.0.0.1:%d/'%ports[4]
        def get(f):
            with urllib.request.urlopen(url+str(f.relative_to("live")),timeout=12) as req:
                data=req.read()
                if req.headers.get('content-encoding')=='gzip':data=gzip.decompress(data)
                assert data==f.read_bytes(), f
                if f.suffix=='.js':assert req.headers['content-type'].startswith('text/javascript')
        files=[f for f in Path('live').rglob('*') if f.is_file() and f.suffix and f.suffix!='.py']
        with ThreadPoolExecutor(6) as pool:list(pool.map(get,files))
        print('PASS static content, exact bytes',len(files))
        c.sendall(b'\x1a3'+bytes.fromhex('011a1a03040506908D4840D6202CC371C32CE0576098'))
        time.sleep(.12)
        with urllib.request.urlopen(url+'aircraft.json') as stream:assert json.load(stream)['aircraft'][0]['category']=='A0'
        print('PASS DF17 emitter category')
    finally:p.terminate();p.wait()
