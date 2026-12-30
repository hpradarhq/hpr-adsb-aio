// Execute the original map data flow with a test DOM and in-memory map sources.
import fs from 'node:fs';import assert from 'node:assert/strict';
const wait=globalThis.setTimeout,empty=()=>{};
class El {
 style={};dataset={};children=[];classList={toggle:empty,remove:empty,add:empty};clientWidth=1440;clientHeight=900;
 get lastChild(){return this.children.at(-1)}get childNodes(){return this.children}
 querySelector(){return null} append(...c){this.children.push(...c)} replaceChildren(...c){this.children=c}
 addEventListener(){} setAttribute(){} remove(){} getContext(){return new Proxy({measureText:s=>({width:s.length*9}),getImageData:()=>({data:[]})},{get:(o,k)=>o[k]??empty})}
}
const nodes={};for(const m of fs.readFileSync('live/index.html','utf8').matchAll(/id="([^"]+)"/g))nodes[m[1]]=new El();
for(const key of ['air','mlat','sea','post'])nodes[key].append(new El(),new El());
for(const key of ['list','set','card'])nodes[key].hidden=true;
const events={},sources={},layers={};
const map=new Proxy({
 on:(n,fn)=>{events[n]=fn},getCanvas:()=>new El(),getCanvasContainer:()=>new El(),isMoving:()=>false,
 getBounds:()=>({getWest:()=>105,getEast:()=>108,getSouth:()=>20,getNorth:()=>22}),getZoom:()=>8.3,
 project:([x,y])=>({x:(x-105)*400,y:(22-y)*400}),getLayer:id=>layers[id],addLayer:l=>layers[l.id]=l,
 addSource:(k,v)=>{sources[k]={data:v.data,setData(d){this.data=d},getData(){return this.data}}},getSource:k=>sources[k],
 querySourceFeatures:()=>[],getCenter:()=>({lat:20.8,lng:106.7}),getBearing:()=>0,
},{get:(o,k)=>o[k]??empty});
const input={aircraft:[{flight:'HVN221',hex:'888001',t:'A321',lat:20.91,lon:106.7,track:45,gs:310,seen:0,alt_baro:14500}]};
Object.assign(globalThis,{window:globalThis,document:{getElementById:i=>nodes[i],documentElement:{},querySelector:()=>null,fonts:{load:async()=>{}},createElement:()=>new El()},localStorage:{getItem:()=>null,setItem:empty},matchMedia:()=>({matches:false}),innerWidth:1440,innerHeight:900,devicePixelRatio:1,Image:El,addEventListener:empty,requestAnimationFrame:empty,setInterval:empty,setTimeout:empty,db:{},liveLAN:false,DEMO:false,skyNotice:console.log,
 maplibregl:{Map:class{constructor(){return map}},NavigationControl:class{}},
 fetch:async p=>Response.json(p==='aircraft.json'?input:p==='stations.json'?[]:p.startsWith('https://')?{layers:[]}:JSON.parse(fs.readFileSync('live/'+p)))});
await import('./live/app.js');
events.load();await new Promise(r=>wait(r,200));
assert.equal(hpr.all()[0].name,'HVN221');
hpr.drawAir(true);
let aircraft=await hpr.src('a');assert.equal(aircraft.length,1);assert.match(aircraft[0].properties.icon,/air-A321\|HVN/);
console.log('PASS local JSON to Live map source',aircraft[0].properties.icon);
