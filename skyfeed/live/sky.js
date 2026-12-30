(()=> {
 const $=id=>document.getElementById(id),desk=$('sfdesk'),frame=$('sfpanel');
 window.skyNotice=m=>{$('sfalert').textContent=m};
 function open(){
   if(!frame.getAttribute('src'))frame.src='console.html';
   if(!desk.open)desk.showModal();
 }
 $('sf').onclick=open;$('exit').onclick=()=>desk.close();
 $('fit').onclick=()=>{const H=window.hpr;if(!H)return;const list=H.all().filter(x=>Number.isFinite(x.lon)&&Number.isFinite(x.lat));if(list.length){let b=new maplibregl.LngLatBounds();for(const x of list)b.extend([x.lon,x.lat]);H.map.fitBounds(b,{maxZoom:11,padding:Math.min(90,innerWidth/5)})}else H.map.flyTo({center:[106.6833,20.8667],zoom:8.3})};
 $('home').onclick=()=>window.hpr?.map.flyTo({center:[106.6833,20.8667],zoom:8.3});
 window.skyFocus=(hex,lat,lon)=>{desk.close();const H=window.hpr;if(!H)return;H.map.flyTo({center:[lon,lat],zoom:10});H.pick('air:'+hex.toLowerCase())};
 window.skyPick=()=>{if(!window.hpr){alert('Bản đồ chưa sẵn sàng');return}desk.close();$('sfpick').hidden=false;window.pickingAntenna=true};
 window.skyPickDone=pt=>{window.pickingAntenna=false;$('sfpick').hidden=true;open();if(pt)frame.contentWindow.putPosition(pt.lat,pt.lng)};
 addEventListener('keydown',e=>{if(e.key==='Escape'&&window.pickingAntenna)window.skyPickDone(null)});
 function prefs(k,d){try{return localStorage.getItem(k)||d}catch{return d}}
 window.liveLAN=prefs('sky.lan','')==='1';
 window.db=JSON.parse(prefs('sky.types','{}'));
 $('meta').textContent=Object.keys(db).length+' ICAO';
 $('lan').textContent='HPRadar LAN · '+(liveLAN?'ON':'OFF');
 $('lan').onclick=()=>{if(!liveLAN&&!confirm('Tra cứu ICAO, callsign và thông tin tuyến qua http://127.0.0.1:8088/live/ trên mạng của anh? Máy chủ phải cho phép CORS.'))return;localStorage.setItem('sky.lan',liveLAN?'0':'1');location.reload()};
 $('metaFile').onchange=async e=>{
   try{
     const f=e.target.files[0];if(!f)return;
     if(f.size>32000000)throw Error('Tối đa 32 MB');
     const obj=JSON.parse(await f.text()),data=Object.create(null);
     for(const [id,v] of Object.entries(obj.aircraft||obj)){
       if(!v)continue;
       const hex=String(v.hex||id).toLowerCase(),type=String(typeof v==='string'?v:v.icao_type||v.type||v.t||'').toUpperCase();
       if(/^[0-9a-f]{6}$/.test(hex)&&/^[A-Z0-9]{2,4}$/.test(type))data[hex]={type,reg:String(v.registration||v.reg||v.r||'').slice(0,15)};
     }
     if(!Object.keys(data).length)throw Error('Cần trường hex và type hoặc JSON theo mã ICAO');
     localStorage.setItem('sky.types',JSON.stringify(data));location.reload();
   }catch(e){alert(e.message)}
 };
 $('resetdb').onclick=()=>{if(confirm('Xóa danh mục ICAO đã nhập trong trình duyệt?')){localStorage.removeItem('sky.types');location.reload()}};
 if(window.DEMO){$('sf').onclick=()=>window.skyNotice('Preview · Sample aircraft only. Run Skyfeed-Tray-R9.1.exe for live telemetry.');$('sfline').textContent='Preview · Simulated aircraft';$('sfperf').textContent='Map and aircraft controls are active';return}
 async function stats(){
  try{
   const r=await (await fetch('telemetry.json',{signal:AbortSignal.timeout(4000)})).json(),rb=r.airnav;
   const more=[r.flightaware,r.fr24].filter(x=>x&&x.enabled);
   const a=r.routes.reduce((s,x)=>s+x.kbit_s,0),b=r.outputs.concat(more).reduce((s,x)=>s+x.kbit_s,rb.kbit_s);
   const good=r.routes.filter(x=>x.state==='decoded').length;
   const errors=r.outputs.concat(more).filter(x=>x.enabled&&x.state!=='sending').length+(rb.enabled&&rb.state!=='sending'?1:0);
   $('sf').classList.toggle('live',!!good&&good===r.routes.length&&!errors&&!r.paused);
   $('sfline').textContent=(r.paused?'Paused':good+'/'+r.routes.length+' RX')+'   ·   ↓ '+a.toFixed(1)+'   ↑ '+b.toFixed(1)+' kbit/s';
   $('sfperf').textContent=(r.cpu_pct_core>=0?'CPU '+r.cpu_pct_core.toFixed(2)+'%   ·   '+r.working_set_mib.toFixed(1)+' MiB   ·   ':'')+(rb.enabled?(rb.managed?(rb.authenticated?'AirNav AUTH_OK · ':'AirNav '):'RB OUT ')+rb.state:r.aircraft+' aircraft')+(errors?'   ·   '+errors+' TX !':'');
  }catch{$('sf').classList.remove('live');$('sfline').textContent='Telemetry offline';$('sfperf').textContent=''}
  setTimeout(stats,2000)
 }
 stats();
})();
