import {targets} from './source.js';
import {planeSvg,useShapes,TYPES,SHAPES} from './planes.js';
const $=id=>document.getElementById(id),m=$('map'),el=(tag,root,text)=>{let e=document.createElement(tag);root.append(e);if(text)e.textContent=text;return e};
document.body.classList.add('flat');m.style.cssText='touch-action:none;cursor:grab;overflow:hidden;background:radial-gradient(circle,#e6f1f3,#b8d7e1)';
for(const id of ['face','gear','craft','post','air'])$(id).hidden=true;
$('q').placeholder='Callsign / ICAO';
let z=8,c=[106.6833,20.8667],drag,chosen,stations=[],all=[],tiles=el('div',m),icons=el('div',m);
const scale=()=>256*2**z,xy=([x,y])=>[(x+180)/360*scale(),(1-Math.asinh(Math.tan(Math.max(-85,Math.min(85,y))*Math.PI/180))/Math.PI)/2*scale()],ll=([x,y])=>[360*x/scale()-180,Math.atan(Math.sinh(Math.PI*(1-2*y/scale())))*180/Math.PI];
const credit=el('a',document.body,'© OpenStreetMap contributors · 2D');credit.href='https://www.openstreetmap.org/copyright';credit.target='_blank';credit.style.cssText='position:absolute;bottom:0;right:0;background:white;padding:2px;font-size:11px';
const bar=el('div',document.body);bar.style.cssText='position:absolute;right:12px;bottom:48px;display:grid';
for(const [k,n] of [['+',1],['−',-1]])el('button',bar,k).onclick=()=>zoom(n);
function zoom(n){z=Math.min(17,Math.max(3,z+n));draw()}
function draw(){
 const [cx,cy]=xy(c),ox=cx-innerWidth/2,oy=cy-innerHeight/2,seen=new Set();
 for(let i=Math.floor(ox/256);i<=(ox+innerWidth)/256;i++)for(let j=Math.floor(oy/256);j<=(oy+innerHeight)/256;j++){
  if(j<0||j>=2**z)continue;
  const id='t_'+z+'_'+i+'_'+j;seen.add(id);let im=$(id);
  if(!im){im=el('img',tiles);im.id=id;im.alt='';im.onerror=()=>{im.hidden=true;skyNotice('Bản đồ nền ngoại tuyến · Chỉ hiển thị vị trí')};im.src='https://tile.openstreetmap.org/'+z+'/'+((i%2**z+2**z)%2**z)+'/'+j+'.png'}
  im.style.cssText='pointer-events:none;position:absolute;left:'+Math.round(i*256-ox)+'px;top:'+Math.round(j*256-oy)+'px;width:256px;height:256px';
 }
 for(const t of [...tiles.children])if(!seen.has(t.id))t.remove();
 icons.replaceChildren();
 function mark(x,y){const [a,b]=xy([x,y]),e=el('button',icons);e.style.cssText='position:absolute;padding:0;border:0;background:none;transform:translate(-50%,-50%);left:'+(a-ox)+'px;top:'+(b-oy)+'px;width:48px;height:48px;overflow:visible';return e}
 for(const s of stations){const p=JSON.parse(localStorage.getItem('skyfeed.pos.'+s.id));if(p){const e=mark(p[1],p[0]);e.textContent='◉ '+s.id;e.style.color='#a3195b'}}
 for(const a of all){
  let key=(a.type||window.db[a.hex]?.type||'').toLowerCase();if(!/^[a-z0-9_-]{1,15}$/.test(key)||(!TYPES.includes(key)&&!Object.hasOwn(SHAPES,key)))key='unknown';
  const e=mark(a.lon,a.lat);e.innerHTML=planeSvg(key,a.id===chosen?'#a3195b':'#03638a','#17324a');
  e.firstChild.style.cssText='width:48px;height:48px;transform:rotate('+(Number(a.course)||0)+'deg)';
  el('small',e,a.name||a.hex).style.cssText='position:absolute;left:42px;top:15px;background:#ffffffed;border-radius:4px;padding:2px 5px;white-space:nowrap;font:bold 12px Text';
  e.onclick=()=>pick(a.id)
 }
 $('zoom').textContent='2D · z'+z;
 const a=all.find(x=>x.id===chosen),card=$('card');card.hidden=!a;
 if(a){card.replaceChildren();el('h1',card,a.name||a.hex);el('p',card,[a.hex.toUpperCase(),a.type,a.reg].filter(Boolean).join(' · '));el('p',card,(a.alt??'—')+' ft   ·   '+(a.speed??'—')+' kt   ·   '+(a.course??'—')+'°');let b=el('button',card,'×');b.className='x';b.onclick=()=>pick(null)}
}
function pick(id){chosen=id;draw()}
$('q').oninput=()=>{const q=$('q').value.toLowerCase(),l=$('hits');l.replaceChildren();l.hidden=!q;if(q)for(const a of all.filter(a=>(a.name+' '+a.hex).toLowerCase().includes(q)).slice(0,8)){el('button',el('li',l),a.name+' · '+a.hex).onclick=()=>{l.hidden=true;c=[a.lon,a.lat];pick(a.id)}}};
m.onwheel=e=>{e.preventDefault();zoom(e.deltaY<0?1:-1)};
m.onpointerdown=e=>{if(window.pickingAntenna){const [x,y]=xy(c),[lng,lat]=ll([x+e.clientX-innerWidth/2,y+e.clientY-innerHeight/2]);skyPickDone({lat,lng});return}if(!e.target.closest('button')){m.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,...xy(c)]}};
m.onpointermove=e=>{if(drag){c=ll([drag[2]+drag[0]-e.clientX,drag[3]+drag[1]-e.clientY]);draw()}};
m.onpointerup=m.onpointercancel=()=>drag=null;
window.hpr={all:()=>all,pick,map:{flyTo:o=>{c=o.center;z=Math.round(o.zoom);draw()},fitBounds:b=>{c=b.getCenter().toArray();for(z=11;z>3;z--){const p=xy(c);if(all.every(a=>xy([a.lon,a.lat]).every((v,i)=>Math.abs(v-p[i])<[innerWidth,innerHeight][i]*.4)))break}draw()}}};
window.skyRefresh=draw;addEventListener('resize',draw);
fetch('shapes.json').then(r=>r.json()).then(j=>useShapes(j.shapes)).catch(()=>{});
async function update(){all=targets(window.metrics?.x||{});try{stations=await(await fetch('stations.json',{signal:AbortSignal.timeout(1500)})).json()}catch{}draw();setTimeout(update,2000)}
draw();update()
