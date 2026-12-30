// Skyfeed-specific input adapter. The original HPRadar Live renderer consumes these objects.
export function targets(snapshot){
 const result=[];
 for(const a of snapshot.aircraft||[]){
  if(!/^[0-9A-F]{6}$/i.test(a.hex)||!Number.isFinite(a.lat)||!Number.isFinite(a.lon)||
    Math.abs(a.lat)>90||Math.abs(a.lon)>180||(a.seen_pos??a.seen)>60)continue;
  const hex=a.hex.toLowerCase();
  result.push({kind:'air',id:'air:'+hex,hex,lat:a.lat,lon:a.lon,name:(a.flight||'').trim(),
   type:a.t||a.type_code||'',reg:a.r||'',cat:a.category||'',alt:a.alt_baro==='ground'?0:a.alt_baro??null,
   speed:a.gs??null,course:a.track??null,hdg:a.true_heading??null,mag:a.mag_heading??null,sel:null,
   climb:a.baro_rate??null,squawk:a.squawk||'',old:a.seen_pos??a.seen??0,mlat:false});
 }
 return result
}
