import fs from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {useShapes,useHelis,planeSvg,SHAPES,drawnHeli} from './live/planes.js';
import {livery,airline} from './live/paint.js';
import {planeIcon} from './live/data.js';
import {targets} from './live/source.js';
const shapes=JSON.parse(fs.readFileSync('live/shapes.json')).shapes,helis=JSON.parse(fs.readFileSync('live/helis.json'));
useShapes(shapes);useHelis(helis);
test('Local tracks · type, flags, stale positions',()=>{
 let a={hex:'888ABC',flight:'HVN123 ',t:'A321',lat:20.5,lon:106.7,seen_pos:1,gs:230,track:140,category:'A3'};
 let t=targets({aircraft:[a,{...a,lat:null},{...a,seen_pos:61},{...a,hex:'invalid'}]});
 assert.equal(t.length,1);assert.equal(t[0].type,'A321');assert.equal(airline(t[0]),'HVN');assert.equal(planeIcon({...t[0],type:''}),'a320');
 assert.ok(SHAPES.A321);assert.ok(drawnHeli('A139'));
});
test('Live artwork · validate every aircraft and helicopter',()=>{
 assert.equal(Object.keys(shapes).length,158);
 for(let k of new Set([...Object.keys(shapes),...Object.keys(helis)])){
  const svg=planeSvg(k,'HVN','#17324a',{cut:'live'},livery('HVN'));
  assert.ok(svg.startsWith('<svg')&&!svg.includes('NaN'),k)
 }
 assert.notEqual(planeSvg('A321','HVN','#17324a',{},livery('HVN')),planeSvg('A321','VJC','#17324a',{},livery('VJC')))
})
