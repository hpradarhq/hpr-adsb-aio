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
        req=[('initialize',{}),('tools/list',{}),('tools/call',{'name':'skyfeed_telemetry'}),('tools/call',{'name':'skyfeed_aircraft'}),('tools/call',{'name':'write'})]
        lines=''.join(json.dumps({'jsonrpc':'2.0','method':k,'params':v,'id':i})+'\n' for i,(k,v) in enumerate(req))
        ans=list(map(json.loads,subprocess.check_output(['python3','skyfeed_mcp.py'],input=lines.encode()).splitlines()))
        assert len(ans[1]['result']['tools'])==2
        assert 'first_hex' not in str(ans[2]) and 'airnav' in str(ans[2]) and 'FLIGHT' in str(ans[3]) and 'error' in ans[4]
        print('MCP PASS')
    finally:p.terminate();p.wait()
