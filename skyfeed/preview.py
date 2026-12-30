from pathlib import Path
import re,gzip,base64,json,sys
L=Path("live")
def b64(b):return base64.b64encode(b).decode()
def read(n):return (L/n).read_text()
s=read('index.html').split('<script src="sky.js">')[0].replace('HPRadar Live · Skyfeed R9.1','Skyfeed R9.1 · Sample traffic').replace('<b>Skyfeed R9.1</b>','<b>R9.1 · DEMO</b>').replace('<span>Open ↗</span>','<span>Credits</span>')
css='\n'.join(read(x) for x in ['maplibre-gl.css','style.css','sky.css'])
for f in L.glob('*.woff2'):css=css.replace('url('+f.name+')','url(data:font/woff2;base64,'+b64(f.read_bytes())+')')
s=re.sub('<link rel="stylesheet" href="[^"]+">','',s).replace('</head>','<style>'+css+'</style></head>')
s=s.replace('<dialog id="sfdesk">','<dialog id="sfdesk"><pre id="legal" style="padding:16px;overflow:auto;white-space:pre-wrap"></pre>')
s+='<script>window.DEMO=true;</script>'
for f in ['sky.js','fzstd.js','maplibre-gl.js']:
 body=read(f).replace('</script','<\\/script')
 s+='<script>\n'+body+'\n</script>'
data={}
for f in L.rglob('*'):
 if f.suffix not in ('.js','.svg','.json','.txt','.md') or f.name in ('sky.js','fzstd.js','maplibre-gl.js'):continue
 key=f.relative_to(L).as_posix()
 data[key]=b64(gzip.compress(f.read_bytes(),mtime=0))
js=r'''
const pack=__PACK__, urls={},decoded={},staticFetch=window.fetch.bind(window);
async function unpack(n){
 if(!(n in decoded)){
 const bytes=Uint8Array.from(atob(pack[n]),c=>c.charCodeAt(0));
 decoded[n]=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
 }
 return decoded[n]
}
const t0=Date.now();
const fleet=[
 ['HVN221','A321',20.94,106.35,82,27800,410],['VJC182','A21N',20.72,106.85,316,12100,287],
 ['SIA819','A359',21.24,106.87,171,34700,458],['KAL483','B77W',20.36,106.21,48,35200,478],
 ['BAV127','A320',20.83,107.31,249,18750,320],['N579','A139',20.59,106.57,92,1800,94],
 ['CPA451','B748',21.33,105.98,112,32400,456],['HVN319','B789',20.32,107.16,23,32200,450],
 ['THA231','A333',21.13,107.45,285,31900,458],['JAL260','B788',20.67,105.76,338,30000,420]];
const tracks=()=>fleet.map(([flight,t,lat,lon,track,alt_baro,gs],i)=>{
 const h=track*Math.PI/180,d=(Date.now()-t0)%300000/3600000*gs/60;
 return {hex:(0x888001+i).toString(16),flight,t,lat:lat+d*Math.cos(h),lon:lon+d*Math.sin(h)/Math.cos(lat*Math.PI/180),track,alt_baro,gs,seen:0}
});
window.fetch=async function(p,opt){
 if(p==='aircraft.json')return Response.json({aircraft:tracks()});
 if(p==='stations.json')return Response.json([]);
 if(typeof p==='string'&&p in pack)return new Response(await unpack(p),{headers:{'Content-Type':'application/json'}});
 return staticFetch(p,opt);
};
async function moduleUrl(name){
 if(urls[name])return urls[name];
 let code=await unpack(name);
 const deps=[...code.matchAll(/from '\.\/([\w-]+\.js)'/g)];
 for(const [,dep] of deps)code=code.replace("from './"+dep+"'","from '"+await moduleUrl(dep)+"'");
 if(name==='app.js'){
  code=code.replace('src: logo || side','src: window.demoPics[logo || side]').replace('src: side || logo','src: window.demoPics[side || logo]').replace('src: ' + String.fromCharCode(96)+'flags/____.svg'+String.fromCharCode(96),"src: window.demoPics['flags/'+cc+'.svg']");
  code=code.replace('center: [106.6833, 20.8667], zoom: innerWidth < 760 ? 7 : 8.3','center: [106.6833, 20.8667], zoom: innerWidth < 760 ? 7 : 8.55');
 }
 urls[name]=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));return urls[name]
}
try{
 window.liveLAN=false;window.db={};window.demoPics={};
 for(const p of Object.keys(pack).filter(p=>p.endsWith('.svg')))demoPics[p]=URL.createObjectURL(new Blob([await unpack(p)],{type:'image/svg+xml'}));
 document.getElementById('sf').onclick=async()=>{
 const legal=document.getElementById('legal');legal.textContent=(await Promise.all(['CREDITS.md','MapLibre-LICENSE.txt','Noto-LICENSE.txt','flags-LICENSE.txt','fzstd-LICENSE.txt','brands-credits.json','GPL.txt'].map(unpack))).join('\n\n');
 document.querySelectorAll('#sfdesk label,#sfdesk a,#sfdesk button:not(#exit),#sfdesk #meta,#sfpanel').forEach(e=>e.hidden=true);
 document.getElementById('sfdesk').showModal()
 };
 await import(await moduleUrl('app.js'));
}catch(e){console.error(e);skyNotice('Open this file in Chrome or Edge with WebGL 2. '+e.message)}
'''.replace('____',chr(36)+'{cc}').replace('__PACK__',json.dumps(data,separators=(',',':')))
s+='<script type="module">\n'+js+'\n</script></body></html>'
Path(sys.argv[1] if len(sys.argv)>1 else 'Skyfeed-R9.1-Preview.html').write_text(s)
