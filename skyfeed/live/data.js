// Pure decoding and geometry, no DOM, so node can test it.
export function aircraft(bytes) {
  const b = bytes.slice().buffer, head = new Uint32Array(b, 0, 11), stride = head[2], out = [];
  const text = (u, from, to) => { let s = ''; for (let i = from; i < to && u[i]; i++) s += String.fromCharCode(u[i]); return s.trim(); };
  for (let o = stride; o + stride <= b.byteLength; o += stride) {
    const s32 = new Int32Array(b, o, stride / 4), u16 = new Uint16Array(b, o, stride / 2), s16 = new Int16Array(b, o, stride / 2), u8 = new Uint8Array(b, o, stride);
    if (!(u8[73] & 64)) continue;
    const hex = (s32[0] & 0xffffff).toString(16).padStart(6, '0');
    out.push({
      id: 'air:' + hex, kind: 'air', hex, lon: s32[2] / 1e6, lat: s32[3] / 1e6,
      name: u8[73] & 8 ? text(u8, 78, 86) : '', reg: text(u8, 92, 104), type: text(u8, 88, 92),
      alt: u8[73] & 16 ? s16[10] * 25 : null, speed: u8[73] & 128 ? s16[17] / 10 : null,
      course: u8[74] & 8 ? s16[20] / 90 : null, climb: u8[75] & 1 ? s16[8] * 8 : null, hdg: u8[74] & 128 ? s16[23] / 90 : null, mag: u8[74] & 64 ? s16[22] / 90 : null, sel: u8[77] & 2 ? s16[15] / 90 : null, squawk: u8[76] & 4 ? u16[16].toString(16).padStart(4, '0') : '', old: head[10] >= 20240218 ? s32[27] / 10 : u16[2] / 10, mlat: u8[67] >> 4 === 5, cat: u8[64] ? u8[64].toString(16).toUpperCase() : '',
    });
  }
  return out;
}
export function ships(bytes, seen, marks) {   // marks: optional Map for buoys and lights (AIS message 21)
  const b = bytes.slice().buffer, v = new DataView(b), size = { 1: 19, 5: 44, 0x15: 34, 2: 20, 6: 15 };
  const text = (o, n) => new TextDecoder().decode(new Uint8Array(b, o, n)).replace(/[\0@].*$/s, '').trim();
  for (let o = 0; o < b.byteLength;) {
    const t = v.getUint8(o), n = t === 8 && o + 12 <= b.byteLength ? 12 + v.getUint16(o + 8, true) : size[t];
    if (!n || o + n > b.byteLength) break;
    if (t === 1 || t === 5) {
      const mmsi = v.getUint32(o + 1, true), id = 'sea:' + mmsi, s = seen.get(id) || { id, kind: 'sea', mmsi, name: '' };
      if (t === 1) {
        const lon = v.getInt32(o + 5, true) / 6e5, lat = v.getInt32(o + 9, true) / 6e5, speed = v.getUint16(o + 13, true) / 10;
        const cog = v.getUint16(o + 15, true) / 10, hdg = v.getUint16(o + 17, true);
        if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) Object.assign(s, { lon, lat, speed: speed < 102.3 ? speed : null, course: cog < 360 ? cog : hdg < 360 ? hdg : null, hdg: hdg < 360 ? hdg : speed < 1 ? s.hdg ?? null : null, at: Date.now() });
      } else Object.assign(s, { shiptype: v.getUint8(o + 5) || s.shiptype, name: text(o + 6, 20) || s.name, call: text(o + 26, 7) || s.call, long: v.getUint16(o + 37, true) + v.getUint16(o + 39, true) || s.long, beam: v.getUint8(o + 41) + v.getUint8(o + 42) || s.beam, fore: v.getUint16(o + 37, true) || s.fore, left: v.getUint8(o + 41) || s.left });   // fore, left: metres from bow and port side to the antenna
      seen.set(id, s);
    } else if (t === 0x15 && marks) {
      const mmsi = v.getUint32(o + 1, true), lon = v.getInt32(o + 6, true) / 6e5, lat = v.getInt32(o + 10, true) / 6e5;
      if (Math.abs(lat) <= 85 && Math.abs(lon) <= 180) marks.set(mmsi, { mmsi, code: v.getUint8(o + 5), lon, lat, name: text(o + 14, 20) });
    }
    o += n;
  }
}
export function ahead(t, seconds) {           // where it should be now, straight line, at most 30 s
  if (!t.speed || t.course == null || t.speed < 0.5) return [t.lon, t.lat];
  const d = t.speed * Math.min(Math.max(seconds, 0), 30) / 3600 / 60, r = t.course * Math.PI / 180;
  return [t.lon + d * Math.sin(r) / Math.max(Math.cos(t.lat * Math.PI / 180), 0.05), t.lat + d * Math.cos(r)];
}
// One ship per screen cell when zoomed out, so a crowded sea costs no more to draw than a quiet one.
export function thin(list, box, cols, rows) {
  const [s, n, w, e] = box, seen = new Set(), out = [], dx = cols / (e - w), dy = rows / (n - s);
  for (const x of list) { if (!(x.lat > s && x.lat < n && x.lon > w && x.lon < e)) continue; const k = ((x.lon - w) * dx | 0) * 4096 + ((x.lat - s) * dy | 0); if (!seen.has(k)) { seen.add(k); out.push(x); } }
  return out;
}
const TYPES = [['r22', /^G2CA$/], ['uh60', /^(S61|AS32|PUMA|NH90|EH10|MI8|MI17|H53S?)$/], ['a320', /^(A318|A319|A320|A321|A1[89]N|A2[01]N)$/], ['b738', /^(B73.|B3[789]M|B3XM|B752|B753)$/], ['a220', /^(BCS.|E1[79].|E75.|E29.|E19.)$/], ['a330', /^(A30.|A310|A33.|A35.|A34.|B76.|B78.)$/], ['b777', /^(B77.|MD11|DC10)$/], ['b747', /^(B74.|BLCF|A124|A225)$/], ['a380', /^A388$/], ['atr72', /^AT[47]./],
  ['dash8', /^(DH8.|SF34|F50|JS..)$/], ['c130', /^(C130|C30J|A400|AN12)$/], ['c17', /^(C17|C5M?|IL76)$/], ['challenger', /^(CL[36].|CRJ.|E135|E145|E35L|F2TH|F900)$/], ['g650', /^(GLF.|GLEX|GL[57]T|G[256]..|GA[5678]C|FA[678]X)$/], ['cj3', /^(C25.|C5[0-9].|C6[58].|C700|C750|LJ..|E50P|E55P|PC24|H25.|BE40|SF50)$/],
  ['tbm', /^(TBM.|PC12|C208|PC6.|PC21|P46T|M600)$/], ['kingair', /^(BE[2369].|B350|BE[59]8|PA3[14]|PA44|DA42|DA62|P68|C4..|SW4|D228|DHC6)$/], ['sr22', /^(SR2.|S22T|DA40|PA24|PA46|M20.|BE3[356]|RV..?|DV20)$/], ['c172', /^(C1..|C2[01].|PA..|P28.|AA5|DR40)$/], ['r22', /^R[24]4$|^R22$/], ['b206', /^(B06|B06T|B47G|B407|R66|GAZL)$/],
  ['as350', /^(AS..|EC[23].|H12.|H13.|H16.)$/], ['h145', /^(EC45|EC35|B429|BK17|A109)$/], ['aw139', /^(A139|A149|A169|A189|B412|S76|S92|EC55|EC75|EC25)$/], ['uh60', /^H60$/], ['ah64', /^H64$/], ['ch47', /^H47$/], ['v22', /^V22$/], ['f16', /^(F16|EUFI|RFAL|F18.|F15|HAWK|T38|L39)$/], ['f35', /^F(35|22)$/], ['b52', /^B52$/], ['glider', /^(GLID|DG..|AS2.|LS.|DISC|VENT|ARCU)$/],
  ['challenger', /^(B712|E54[05]|E55\d|E45X|GALX|FA50|FA20|HA4T|G150|J328|MD[89].|F70|F100|AJ27)$/], ['a320', /^C919$/], ['cj3', /^(HDJT|EA50|PRM1|BE4W|S22J)$/], ['kingair', /^(B190|AC50|AC[69].|C310|C340|C303|P06T|TWEN|SW3|E110|E121|BN2P|MU2|PIAT)$/], ['tbm', /^(TEX2|PC7|PC9|KODI|EPIC|M700|TUCA)$/],
  ['c172', /^(T206|P208|P210|C[78]2R|C42|CC11|HUSK|ULAC|SAVG|MAUL|CH7.|CH60|KFOX|EV97)$/], ['glider', /^(G109|G103|TWI.|SF25|S10S|S12|PIVI|DUOD|NIMB|JANU|KR34)$/], ['balloon', /^(BALL|SHIP)$/], ['vehicle', /^(TWR|GND|SERV)$/]];
const CATS = { A1: 'c172', A2: 'cj3', A3: 'a320', A4: 'b738', A5: 'a330', A6: 'f16', A7: 'as350', B1: 'glider', B2: 'balloon', B4: 'gyro', B6: 'quad' }, found = new Map();
export function planeIcon(x) {
  const slow = x.type && x.speed < 180, k = x.type + ' ' + x.cat + (x.alt > 20000) + slow;   // a listed but rare type flying slowly is nearly always a light single
  if (found.has(k)) return found.get(k);
  const v = TYPES.find(([, r]) => x.type && r.test(x.type))?.[0] || CATS[x.cat] || (x.cat?.[0] === 'C' ? 'vehicle' : x.alt > 20000 ? 'a320' : slow ? 'sr22' : 'unknown'); found.set(k, v); return v;
}
export function shipIcon(x) {
  const n = x.shiptype || 0, one = { 30: 'trawler', 31: 'tug', 32: 'tug', 33: 'dredger', 35: 'frigate', 36: 'sailmono', 37: 'motoryacht', 50: 'pilot', 51: 'sarboat', 52: 'tug', 55: 'police' };
  return one[n] || (n >= 80 && n < 90 ? 'crude' : n >= 70 && n < 80 ? x.long >= 180 ? 'container' : 'general' : n >= 60 && n < 70 ? 'ropax' : n >= 40 && n < 50 ? 'hsc' : 'workboat');
}
export const shipKind = n => n >= 80 && n < 90 ? 'tanker' : n >= 70 && n < 80 ? 'cargo' : n >= 60 && n < 70 ? 'passenger' : n === 30 ? 'fishing' : n === 52 || n === 31 || n === 32 ? 'tug' : 'ship';
// Where the nose points. The selected heading is the autopilot's target, often a bare 0, so it goes last;
// in fast movement a nose more than 60 degrees off the track is a bad sensor.
export function nose(x) {
  const wild = h => x.course != null && x.speed > 40 && Math.abs((h - x.course + 540) % 360 - 180) > 60;
  return [x.hdg, x.course, x.mag, x.sel].find(h => h != null && (h === x.course || !wild(h))) ?? 0;
}
