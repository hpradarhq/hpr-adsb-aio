from testbase import *
with ExitStack() as ctx:
    a,b=server(ctx),server(ctx)
    with ExitStack() as tmp:
        ports=[s.getsockname()[1] for s in [a,b,server(tmp),server(tmp)]]
    p=subprocess.Popen(['out/harness']+list(map(str,ports))+['18089'])
    try:
        c=ctx.enter_context(a.accept()[0]);d=ctx.enter_context(b.accept()[0])
        d.sendall(b'MSG,1,1,1,abcdef,1,,,,,FLIGHT\r\n')
        time.sleep(.2)
        subprocess.run(['node','check-ui.cjs','18089'],check=True)
    finally:p.terminate();p.wait()
