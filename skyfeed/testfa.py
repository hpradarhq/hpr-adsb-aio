from testbase import *
import os,tempfile,ssl,struct,urllib.error
uuid='12345678-1234-4567-89ab-0123456789ab'
configured=('config '+uuid).encode()
if os.getenv('PIAWARE_LOGIN_TCL'):
    reference=subprocess.check_output(['tclsh','compare-login.tcl',os.environ['PIAWARE_LOGIN_TCL']]).rstrip()
    assert configured==reference
    print('PASS PiAware gather_login_info configured feeder_id reference')
def pkt(m):return b'\x1a3'+bytes.fromhex('011a1a0304050690'+m)
def trial(mode):
    with ExitStack() as ctx:
        directory=Path(ctx.enter_context(tempfile.TemporaryDirectory()))
        key,cert=directory/'key.pem',directory/'cert.pem'
        name='invalid.example' if mode=='badcert' else 'piaware.flightaware.com'
        subprocess.run(['openssl','req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN='+name,'-addext','subjectAltName=DNS:'+name,'-keyout',key,'-out',cert],check=True,stderr=subprocess.DEVNULL)
        tls=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER);tls.load_cert_chain(cert,key)
        if mode in ('optional','required'):
            tls.verify_mode=ssl.CERT_OPTIONAL if mode=='optional' else ssl.CERT_REQUIRED
        a,b,cloud=server(ctx),server(ctx),server(ctx)
        with ExitStack() as tmp:ports=[s.getsockname()[1] for s in [a,b,server(tmp),server(tmp),server(tmp)]]
        url=f'http://127.0.0.1:{ports[4]}'
        p=subprocess.Popen(['out/harness']+list(map(str,ports)),env=dict(os.environ,SKY_FA_PORT=str(cloud.getsockname()[1]),SKY_FA_CA='ca/flightaware-root.cert.pem' if mode=='untrusted' else str(cert)))
        def get(name='telemetry'):
            raw=urllib.request.urlopen(url+'/'+name+'.json',timeout=3).read()
            assert uuid.encode() not in raw.lower() and b'private-string' not in raw
            return json.loads(raw)['flightaware']
        def detail(allowed,origin=url,marker='R9.4',method='POST'):
            req=urllib.request.Request(url+'/flightaware/reason',headers={'Origin':origin,'X-Skyfeed':marker},method=method)
            try:
                with urllib.request.urlopen(req,timeout=2) as response:
                    assert allowed and response.headers['Cache-Control']=='no-store'
                    assert response.headers.get_content_type()=='text/plain'
                    value=response.read()
                    assert uuid.encode() not in value.lower() and len(value)<512
                    return value
            except urllib.error.HTTPError as ex:
                assert not allowed and ex.code==404
        def apply(body):
            req=urllib.request.Request(url+'/apply',body.encode(),{'Origin':url,'X-Skyfeed':'R3'})
            return json.load(urllib.request.urlopen(req))
        try:
            src=ctx.enter_context(a.accept()[0]);sbs=ctx.enter_context(b.accept()[0])
            body=f'1\nI,0,1,0,127.0.0.1,{ports[0]},{ports[2]}\nI,1,1,1,127.0.0.1,{ports[1]},{ports[3]}\nB,0,0,0,-,32004,push\nF,1,0,{uuid}'
            for bad in (body.replace(uuid,'bad'),body.replace('F,1,0','F,1,1')):assert not apply(bad)['ok']
            assert apply(body)['ok']
            raw=ctx.enter_context(cloud.accept()[0]);raw.settimeout(4)
            if mode in ('badcert','untrusted'):
                try:tls.wrap_socket(raw,server_side=True);raise AssertionError()
                except ssl.SSLError:pass
                time.sleep(.12);r=get();assert not r['authenticated'] and r['last_event']=='tls_verify',r
                return
            if mode=='required':
                try:tls.wrap_socket(raw,server_side=True);raise AssertionError()
                except ssl.SSLError:pass
                time.sleep(.15);r=get();assert not r['authenticated'] and not r['reports_queued'] and not r['tx_bytes'],r
                return
            conn=ctx.enter_context(tls.wrap_socket(raw,server_side=True))
            assert conn.version()=='TLSv1.3'
            reader=ctx.enter_context(conn.makefile('rb'))
            login=reader.readline()
            fields=login.rstrip(b'\n').split(b'\t')
            assert fields[::2].count(b'feeder_id')==1 and fields[fields.index(b'feeder_id')+1]==configured
            assert b'type\tlogin' in login and b'piaware_version' not in login
            assert get()['id_format']=='config_uuid' and not get()['reason_available']
            detail(False)
            assert get('config')['hasKey']
            assert get()['state']=='auth' and get()['server_cert_verified']
            assert conn.getpeercert() is None
            call=pkt('8D4840D6202CC371C32CE0576098')
            src.sendall(call);time.sleep(.15)
            assert not get()['reports_queued']
            cases={
                'reject':('fail','', 'login_rejected','absent','unspecified'),
                'collision':('error','\treason\tAlready connected private-string '+uuid,'login_rejected','absent','duplicate_session'),
                'private':('error','\treason\tBad login. private-string '+uuid+' 127.0.0.1 user@example.org <script>','login_rejected','absent','other'),
                'unknown':('private-string','\treason\tprivate-string','login_rejected','absent','other'),
                'mismatch':('ok','\tfeeder_id\t'+uuid[:-1]+'c','feeder_id_mismatch','different',''),
                'invalid':('ok','\tfeeder_id\tbad','feeder_id_invalid','invalid',''),
            }
            if mode in cases:
                status,fields,event,identity,reason=cases[mode]
                conn.sendall(('type\tlogin_response\tstatus\t'+status+fields+'\r\n').encode());time.sleep(.2)
                r=get()
                assert r['state']=='rejected' and r['last_event']==event and r['server_cert_verified'],r
                assert r['login_status']==('other' if mode=='unknown' else status) and r['id_check']==identity and r['reason_class']==reason,r
                assert not r['authenticated'] and not r['reports_queued'] and not r['tx_bytes'] and not r['tls']
                assert r['reason_available']==(mode in ('private','collision','unknown'))
                if mode=='private':
                    detail(False,origin='http://example.invalid')
                    detail(False,marker='wrong')
                    detail(False,method='GET')
                    assert detail(True)==b'Bad login. private-string [hidden] [hidden] [hidden] [hidden]'
                    assert apply('2'+body[1:].replace('F,1,0','F,0,0').replace(uuid,'*'))['ok']
                    detail(False)
                elif not r['reason_available']:detail(False)
                return
            conn.sendall(b'type\tlogin_res');time.sleep(.08)
            conn.sendall(b'ponse\tstatus\tok\tfeeder_id\t'+(uuid.upper() if mode=='optional' else uuid).encode()+b'\ntype\talive\tclock\t1700000000\n')
            assert b'type\talive' in reader.readline()
            assert get()['authenticated'] and get()['id_check']=='match'
            src.sendall(call+pkt('8D40621D58C386435CC412692AD6')+pkt('8D40621D58C382D690C8AC2863A7')+pkt('8D485020994409940838175B284F'))
            sbs.sendall(b'MSG,1,1,1,4840D6,1,,,,,WRONG,9999,10,20,11,22\r\n')
            lines=[reader.readline() for i in range(3)]
            assert all(x.startswith(b'!\t') and x.endswith(b'\t_v\t9E\n') for x in lines)
            assert b'KLM1023 ' in lines[0] and b'WRONG' not in b''.join(lines)
            if os.getenv('ADEPT_TCL'):subprocess.run(['tclsh','compare-codec.tcl',os.getenv('ADEPT_TCL')]+[x[:-1].hex() for x in lines],check=True)
            def unpack(x):
                it=iter(x.split(b'\t')[1]);return bytes({116:9,110:10,92:92}[next(it)] if c==92 else c for c in it)
            data=unpack(lines[1])
            assert data[:5]==bytes.fromhex('4904002000') and data[16:19]==bytes.fromhex('40621d'),data.hex()
            assert struct.unpack_from('>i',data,8)[0]==38000
            lat,lon=struct.unpack_from('>ii',data,21)
            assert abs(lat-5225720)<15 and abs(lon-391937)<15
            r=get();assert r['tx_bytes'] and r['reports_queued']==3 and not r['cloud_verified']
            assert apply('2'+body[1:].replace(uuid,'*'))['ok'] and get()['authenticated']
            assert apply('3'+body[1:].replace('F,1,0','F,0,0').replace(uuid,'-'))['ok']
            assert not get('config')['hasKey'] and get()['state']=='off'
        finally:p.terminate();p.wait()
for mode in ['badcert','untrusted','required','optional','reject','collision','private','unknown','invalid','mismatch','success']:
    trial(mode);print('PASS FlightAware TLS loopback',mode)
