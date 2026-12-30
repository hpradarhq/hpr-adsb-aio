from testbase import *
import os,tempfile
with ExitStack() as ctx:
    a,b=server(ctx),server(ctx)
    with ExitStack() as tmp:ports=[s.getsockname()[1] for s in [a,b]+[server(tmp) for _ in range(5)]]
    tmp=ctx.enter_context(tempfile.TemporaryDirectory())
    url='http://127.0.0.1:%d'%ports[4]
    exe=os.environ.get('READSB','../readsb/readsb')
    log=ctx.enter_context(open('out/readsb-rb.log','w'))
    readsb=subprocess.Popen([exe,'--net','--net-bind-address=127.0.0.1','--net-bi-port='+str(ports[5]),'--net-ingest','--write-json='+tmp,'--write-json-every=1','--debug=n'],stdout=log,stderr=log)
    p=subprocess.Popen(['out/harness']+list(map(str,ports[:5])))
    try:
        c=ctx.enter_context(a.accept()[0]);d=ctx.enter_context(b.accept()[0]);time.sleep(.8)
        uid='12345678-1234-4567-89ab-0123456789ab'
        data=f'''1
I,0,1,0,127.0.0.1,{ports[0]},{ports[2]}
I,1,1,1,127.0.0.1,{ports[1]},{ports[3]}
B,0,1,0,127.0.0.1,{ports[5]},push'''
        req=urllib.request.Request(url+'/apply',data.encode(),{'Origin':url,'X-Skyfeed':'R3'})
        assert json.load(urllib.request.urlopen(req))['ok']
        for i in range(34):
            c.sendall(b'\x1a3'+bytes.fromhex('011a1a03040506908D4840D6202CC371C32CE0576098'))
            time.sleep(.2)
        print(json.load(urllib.request.urlopen(url+'/telemetry.json'))['outputs'])
        print(os.listdir(tmp))
        for name in ['aircraft','clients']:
            f=Path(tmp,name+'.json')
            if f.exists():print(f.read_text()[:350])
        info=json.load(urllib.request.urlopen(url+'/telemetry.json'))['airnav']
        assert info['connected'] and info['tx_bytes']==816 and info['direction']=='out' and not info['listening']
        print('RBFeeder OUT to readsb Beast receiver',info)
        assert '4840d6' in Path(tmp,'aircraft.json').read_text().lower()
    finally:
        p.terminate();p.wait();readsb.terminate();readsb.wait()
