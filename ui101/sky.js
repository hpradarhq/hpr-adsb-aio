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
 let last,changed=0,pending,cache,stamp=0,history=[];
 window.skySnapshot=async()=>{
   if(cache&&Date.now()-stamp<800)return cache;
   if(pending)return pending;
   pending=(async()=>{
    const r=await fetch('/aircraft.json',{cache:'no-store',signal:AbortSignal.timeout(4200)});
    if(!r.ok)throw Error('offline');
    const x=await r.json(),now=Date.now();
    if(!Array.isArray(x.aircraft)||!Number.isFinite(x.now)||!Number.isFinite(x.messages))throw Error('schema');
    if(x.now!==last?.now)changed=now;
    if(now-changed>6000)throw Error('stale');
    if(!last||x.now<last.now||x.messages<last.messages)history=[];
    const rate=last&&x.now>last.now&&x.messages>=last.messages?(x.messages-last.messages)/(x.now-last.now):null;
    if(rate!==null)history.push(rate); history=history.slice(-45);
    last=x;stamp=now;cache=x;return x;
   })().finally(()=>pending=null);
   return pending;
 };
 async function refresh(){
   try{
    const x=await skySnapshot(),v=history.at(-1),n=x.aircraft.length;
    const flying=x.aircraft.filter(a=>Number.isFinite(a.lat)&&Number.isFinite(a.lon)&&(a.seen_pos??a.seen??0)<=60).length;
    $('sf').classList.toggle('live',v>0);
    $('sfline').textContent=n+' aircraft  ·  '+flying+' positioned';
    $('sfperf').textContent=(v==null?'Sampling':v.toFixed(1)+' msg/s')+'  ·  '+x.messages.toLocaleString()+' messages';
    window.metrics={x,v,history,flying};frame.contentWindow?.showData?.(window.metrics);
   }catch(e){
    window.metrics=null;cache=null;history=[];if(e.message!=='stale')last=null;
    $('sf').classList.remove('live');$('sfline').textContent=e.message==='stale'?'Stale snapshot':'Receiver offline';
    $('sfperf').textContent='Check SSH and R10';frame.contentWindow?.showData?.(null)
   }
   setTimeout(refresh,1800);
 }
 refresh();
})();
