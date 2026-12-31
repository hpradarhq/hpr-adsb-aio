"""Static overlay + three read-only R10 loopback endpoints. Python 3.9+."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from http.client import HTTPConnection
from pathlib import Path
from urllib.parse import urlsplit
import argparse, mimetypes, json
root=Path(__file__).resolve().parent
live=root.parent/'skyfeed'/'live'
parser=argparse.ArgumentParser()
parser.add_argument('--upstream',type=int,default=28089)
args=parser.parse_args()
app=(live/'app.js').read_text(encoding='utf8')
start=app.index("const r = await fetch('aircraft.json'")
end=app.index('if(held)',start)
app=app[:start]+'const snap=await window.skySnapshot();'+app[end:]
app=app.replace('place = x => SET.glide ?', "place = x => SET.glide && !airFail && age(x)<6 ?").replace('if(Date.now()-airAt>60000)air=[]','air=[]')
app=app.replace('Find a flight, ship or number','Callsign, registration or ICAO')
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def do_GET(self):
        if self.headers.get('Host') not in ('127.0.0.1:28101','localhost:28101'):
            return self.send_error(403)
        name=urlsplit(self.path).path.lstrip('/') or 'index.html'
        mime=mimetypes.guess_type(name)[0] or 'application/octet-stream'
        if name.endswith('.js'): mime='text/javascript'
        if name in ('aircraft.json','stations.json','routes.json'):
            conn=HTTPConnection('127.0.0.1',args.upstream,timeout=3)
            try:
                conn.request('GET','/'+name)
                response=conn.getresponse()
                if response.status!=200: return self.send_error(502)
                data=response.read(4194305)
                if len(data)>4194304: return self.send_error(502)
                json.loads(data)
                mime='application/json'
            except Exception: return self.send_error(502)
            finally: conn.close()
        elif name=='app.js': data=app.encode()
        elif name in ('index.html','console.html','sky.js','sky.css','fallback.js'):
            data=(root/name).read_bytes()
        else:
            path=(live/name).resolve()
            if not path.is_relative_to(live) or not path.is_file(): return self.send_error(404)
            data=path.read_bytes()
        self.send_response(200)
        self.send_header('Content-Type',mime+'; charset=utf-8' if mime.startswith('text/') else mime)
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Cache-Control','no-store' if name in ('aircraft.json','stations.json','routes.json') else 'no-cache')
        self.end_headers()
        self.wfile.write(data)
if __name__=='__main__':
    print('Skyfeed R10.1  http://127.0.0.1:28101/   JSON via localhost',args.upstream,flush=True)
    ThreadingHTTPServer(('127.0.0.1',28101),Handler).serve_forever()
