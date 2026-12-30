import { targets } from './source.js';
import { nice, split, fonts, keyOf, plan, paint as paintTag } from './names.js';
import { useBrands, countryOf, lineOf as shipLine, logoOf, sideOf } from './brands.js';
import { aircraft, ships, ahead, shipKind, thin, planeIcon, nose } from './data.js';
import { altColor, AC_CATCOL } from './foundry.js';
import { airline, livery, mainColour } from './paint.js';
import { useDossiers, dossier, byImo, newest } from './dossier.js';
import { FLEET, shipShape, frame, shipSvg, useDecks, hasDeck } from './ships.js';
import { aisMark, lookOf, markSvg, glowSvg, lampAt, burns, saying, LAMP } from './marks.js';
import { useGround } from './ground.js';
import { TYPES, SHAPES, useShapes, useHelis, drawnHeli, planeSvg, bladeSvg, hubs, military, outline, scaleOf } from './planes.js';
import { arrange, spread, Space, sizeAt, sizeRule, turned } from './place.js';
import { SET, settings } from './settings.js';
import { lie } from './berth.js';
const $ = id => document.getElementById(id), get = k => { try { return localStorage.getItem('hpr-live-' + k); } catch { return null; } }, put = (k, v) => { try { localStorage.setItem('hpr-live-' + k, v); } catch {} };
const L = {
  en: { find: 'Find a flight, ship or number', relax: 'Simple', pro: 'Full', air: 'Aircraft', sea: 'Ships', wait: 'connecting', lost: 'no signal', late: s => `${s} s behind`, none: 'Not found in this view', height: 'Altitude', speed: 'Speed', dir: 'Heading', close: 'Close', settings: 'Settings', note: window.DEMO?'Demo aircraft · Skyfeed R5':'Skyfeed · Local ADS-B',
    list: n => `${n} targets in view`, ground: 'On ground', noroute: 'Route unknown', noname: 'Unnamed ship', plane: 'Aircraft', mlat: 'MLAT', post: 'Stations', mlatsay: (n, m) => `MLAT position from ${n} stations, about ${m} m off`, jump: n => `See ${n} MLAT aircraft elsewhere`, posts: n => `${n} stations around here`, postsub: 'Local antenna position', cap: { air: 'ADS-B', mlat: 'MLAT', sea: 'AIS' }, climb: 'Climb', reg: 'Registration', type: 'Type', call: 'Call sign', pos: 'Position', still: 'Not moving', kinds: { tanker: 'Tanker', cargo: 'Cargo ship', passenger: 'Passenger ship', fishing: 'Fishing boat', tug: 'Tug', ship: 'Ship' }, dirs: ['North', 'North-east', 'East', 'South-east', 'South', 'South-west', 'West', 'North-west'] },
};
let lang = 'en', face = get('face') === 'pro' ? 'pro' : 'relax', chosen = null, follow = false, air = [], airAt = 0, seaAt = 0, airFail = false, ws, mlat = [], mlatAt = 0, posts = [], postShown = [], postAt = 0, held = 0;
const clock = () => held || Date.now(), marks = new Map(), fresh = new Map(), trails = new Map();
const sea = new Map(), seaCount = () => { let n = 0; for (const s of sea.values()) if (inside(s)) n++; return n; }, on = Object.fromEntries(['air', 'mlat', 'sea', 'post'].map(k => [k, k==='sea'||k==='mlat'?false:get('on-' + k) !== '0'])), facts = new Map(), t = () => L[lang], num = n => Math.round(n).toLocaleString('en-GB');
const INK = '#17324a', HALO = '#f6fafb', PICK = '#a3195b', BLUE = '#0b6fa4';
const [style] = await Promise.all([fetch('https://tiles.openfreemap.org/styles/positron',{signal:AbortSignal.timeout(8000)}).then(r => {if(!r.ok)throw Error();return r.json()}).catch(()=>{skyNotice('OpenFreeMap offline · positions only');return {version:8,sources:{},glyphs:'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',layers:[{id:'offline',type:'background',paint:{'background-color':'#c3dde8'}}]}}), fonts(), fetch('dossiers.json').then(r => r.json()).then(useDossiers).catch(() => {}), fetch('shapes.json').then(r => r.json()).then(j => useShapes(j.shapes)).catch(() => {}), fetch('helis.json').then(r => r.json()).then(useHelis).catch(() => {}), fetch('decks.json').then(r => r.json()).then(useDecks).catch(() => {}), Promise.all(['flags', 'sideviews', 'brands'].map(n => fetch(n + '.json').then(r => r.ok ? r.json() : null).catch(() => null))).then(v => useBrands(...v))]);   // without the outlines the plainer drawings stay
const paint = { background: ['background-color', '#f3e9c9'], water: ['fill-color', '#c3dde8'], park: ['fill-color', '#e6e3bd'], landcover_wood: ['fill-color', '#e6e3bd'], landuse_residential: ['fill-color', '#ecd692'] };
const english = ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']];
for (const l of style.layers) {
  if (paint[l.id]) l.paint = { ...l.paint, [paint[l.id][0]]: paint[l.id][1] };
  if (l.type === 'symbol' && l.layout?.['text-field'] && !/shield/.test(l.id)) l.layout['text-field'] = ['case', ['==', ['get', 'name:vi'], 'Biển Đông'], 'East Sea', english];
}
const map = new maplibregl.Map({ container: 'map', style, center: [106.6833, 20.8667], zoom: innerWidth < 760 ? 7 : 8.3, minZoom: 3, maxZoom: 17.5, attributionControl: { compact: true }, fadeDuration: 0, dragRotate: false, pitchWithRotate: false });
map.addControl(new maplibregl.NavigationControl({showCompass:false}),'bottom-right');
const point = (x, extra) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: x }, properties: extra });
const label = x => x.name || (x.kind === 'air' ? x.reg || x.hex.toUpperCase() : t().noname);
let edge = [0, 0, 0, 0];                      // south, north, west, east; read once per move, not once per ship
const readEdge = () => { const b = map.getBounds(); edge = [Math.max(b.getSouth(), -90), Math.min(b.getNorth(), 90), Math.max(b.getWest(), -180), Math.min(b.getEast(), 180)]; };
const box = () => edge.map(n => n.toFixed(2)), inside = x => x.lat > edge[0] && x.lat < edge[1] && x.lon > edge[2] && x.lon < edge[3];
/* the chip All, Planes, Helis: tilt-rotors count as helicopters; the chosen aircraft always stays */
let craft = ['plane', 'heli'].includes(get('craft')) ? get('craft') : 'all'; const isHeli = x => !!hubs(shape(x).split('-')[1]), craftOk = x => craft === 'all' || x.id === chosen || isHeli(x) === (craft === 'heli') && !(craft === 'plane' && x.cat?.[0] === 'C');
const all = () => [...(on.air ? air : []), ...(on.mlat ? mlat : []), ...(on.sea ? [...sea.values()].filter(s => s.lat != null) : [])];
const find = id => id && (/^(field|port):/.test(id) ? spots.find(s => s.id === id) : id.startsWith('light') ? lights?.[+id.slice(6)] : id.startsWith('mark') ? marks.get(+id.slice(5)) : id.startsWith('post') ? postShown.find(p => p.id === id || p.of.includes(id)) : id.startsWith('air') ? air.find(a => a.id === id) || mlat.find(a => a.id === id) : sea.get(id));
const quick = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---- icons: our own drawings (planes, ships, marks), made once per shape, colour and style, when the map first asks ---- */
const VEHICLE = { C1: 'emergency', C2: 'car', C3: 'mast' }, PAINT = { orange: '#f0660f', blue: '#1f5fbf', yellow: '#f2a900', green: '#0f8a6a' };
function shape(x) { if (SHAPES[x.type]) return 'air-' + x.type; let k = drawnHeli(x.type) ? x.type : planeIcon(x); if (k === 'vehicle') k = x.type === 'TWR' ? 'mast' : VEHICLE[x.cat] || 'car'; if (!TYPES.includes(k) && !drawnHeli(k)) k = 'unknown'; return (hubs(k) && x.alt > 0 && SET.rotors ? 'spin-' : 'air-') + k; }
const flag = x => x.kind === 'air' && SET.aircol === 'real' ? airline(x) : '';
function hue(x) {                             // the colour an icon is painted with, or an airline's three letters
  if (x.kind !== 'air') return SET.shipcol === 'type' ? FLEET[shipShape(x)][0] : BLUE;
  if (flag(x)) return flag(x); if (x.mlat) return '#7c3aed';
  if (SET.aircol === 'real' && military(x.type)) return '#7f8c99'; return SET.aircol === 'alt' ? altColor(x.alt == null || x.alt <= 0 ? 'ground' : Math.round(x.alt / 2000) * 2000) : SET.aircol === 'type' ? AC_CATCOL[x.cat] || PAINT.blue : PAINT[SET.paint];
}
const tone = x => { if (x.id === chosen) return PICK; const h = hue(x); return h[0] === '#' || !livery(h) ? h : mainColour(h); };   // tracks and speed lines
/* ships: the same size for all far away, their true length and beam once that is larger */
const base = z => Math.min(.6, z <= 8 ? .34 : .34 + (z - 8) * .05), LONG = 50;   // a hull is 50 pixels long in its picture
const airBase = z => (z <= 6 ? .6 + Math.max(0, z - 3) * .1 : Math.min(1.1, .9 + (z - 6) * .04)) * SET.size / 100, PX = 58 / 88, perPixel = lat => 78271.5 * Math.cos(lat * Math.PI / 180);   // metres in a pixel at zoom 0
function vessel(x) {
  const kind = shipShape(x), f = SET.scale && x.lat != null && sure(x) && frame(x), far = FLEET[kind][5] * SET.size / 100, z = map.getZoom(), r0 = f ? f.l / (perPixel(x.lat) * LONG) : 0, real = r0 * 2 ** z > far * base(z), r = real ? r0 : 0, size = sizeAt(z, base, far, r);
  const ratio = real ? Math.min(9, Math.max(2, Math.round(f.ratio * 2) / 2)) : Math.min(3.6, FLEET[kind][4]);
  const dots = size * LONG * devicePixelRatio, fine = !real ? 0 : dots < 105 || !hasDeck(kind) && dots < 380 ? 1 : dots < 480 ? 2 : 3;   // the longer on the screen, the finer the picture; no wakes (owner, 29 Dec 2026)
  return { size, long: 100 * size / 2, wide: 100 / ratio * size / 2 + 1, key: `ship-${kind}.${ratio * 10}.${fine}.${fine > 1 && f.l < 210 ? 1 : 0}${fine > 1 && /container|bulk|general|mpp|tanker|gas|pctc/.test(kind) ? '.' + Math.round(f.l / 10) : '.'}${fine > 1 && dossier(x) ? '.' + dossier(x).imo : ''}`, r, far, off: real ? [+(f.right * LONG / f.l).toFixed(1), +(-f.ahead * LONG / f.l).toFixed(1)] : [0, 0], half: size * LONG / 2 };
}
const rests = x => x.hdg == null && !(x.speed >= .5), sure = x => x.hdg != null || !rests(x) && x.course != null || !!x.lie;   // at rest the course is only drift: a big ship is laid along its quay (settle), a small one keeps the small picture
let look = 1; const made = new Set(), iconId = (key, col, line) => [key, col, line, look].join('|');
const picture = svg => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = 'data:image/svg+xml,' + encodeURIComponent(svg); });
function need(id) {
  const [key, col, line, n] = id.split('|'); if (!n || +n !== look || map.hasImage(id)) return; made.add(id);
  const [what] = key.split('-'), rest = key.slice(what.length + 1); if (what === 'tag') { const sharp = Math.min(3, Math.max(2, Math.ceil(devicePixelRatio))); return map.addImage(id, paintTag(rest, col, sharp), { pixelRatio: sharp }); }
  if (what === 'spin' || what === 'air') return aircraftPicture(id, rest, col, line, what === 'spin' && !quick);
  if (what === 'ship') { const [kind, ratio, fine, cranes, tens, imo] = rest.split('.'), real = byImo(imo); return still(id, shipSvg(kind, real && SET.shipcol === 'type' ? real.hull : col, line, ratio / 10, SET, +fine, cranes === '1', tens ? tens * 10 : undefined, real), 34, 80, [3, 8, 11, 20][fine]); }
  if (what === 'mark') return still(id, markSvg(rest), 40, 58, 3); if (what === 'glow') { const [c, y] = rest.split(':'); return still(id, glowSvg(LAMP[c], y), 40, 58, 2); }
  if (what === 'post') return still(id, POST(col), 36, 44, 3);
  if (what === 'spot') return still(id, SPOT[rest], 24, 24, 4);
}
/* a picture that does not move: w x h on the map, drawn `sharp` times finer */
function still(id, svg, w, h, sharp) {
  const W = w * sharp, H = h * sharp; map.addImage(id, { width: W, height: H, data: new Uint8Array(W * H * 4) }, { pixelRatio: sharp });
  picture(svg.replace(/width="[\d.]+" height="[\d.]+"/, `width="${W}" height="${H}"`)).then(i => { const c = canvas(W, H), g = c.getContext('2d'); if (!id.startsWith('glow')) halo(g); g.drawImage(i, 0, 0, W, H); if (map.hasImage(id)) map.updateImage(id, g.getImageData(0, 0, W, H)); });
}
const SPOT = { field: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-24 -24 48 48" width="48" height="48"><circle r="17" fill="#f6fafb" stroke="${INK}" stroke-width="2.600"/><path d="M-11 9L11-9M-4 11.500L9 1M-9-1L4-11.500" stroke="${INK}" stroke-width="3.600" stroke-linecap="round"/></svg>`,
  port: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-24 -24 48 48" width="48" height="48"><rect x="-16" y="-16" width="32" height="32" rx="7" fill="${BLUE}" stroke="${INK}" stroke-width="2.200"/><path d="M0-5V11M-5-1H5M-10 3Q-8 11 0 11Q8 11 10 3" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/><circle cy="-8" r="2.800" fill="none" stroke="#fff" stroke-width="2.600"/></svg>` };
const POST = col => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-36 -76 72 88" width="72" height="88" stroke-linejoin="round" stroke-linecap="round"><path d="M-16 4Q0-4 16 4Q0 11-16 4Z" fill="#fff" fill-opacity=".8"/><path d="M-10 4L0-40L10 4M-7.500-8H7.500M-5-20H5M-7.500-8L5-20M7.500-8L-5-20M-10 4L7.500-8M10 4L-7.500-8" fill="none" stroke="#fff" stroke-width="6"/><path d="M-10 4L0-40L10 4M-7.500-8H7.500M-5-20H5M-7.500-8L5-20M7.500-8L-5-20M-10 4L7.500-8M10 4L-7.500-8" fill="none" stroke="${INK}" stroke-width="2.600"/><path d="M-10-52Q-16-44-10-36M10-52Q16-44 10-36M-18-58Q-28-44-18-30M18-58Q28-44 18-30" fill="none" stroke="${col}" stroke-width="3.400"/><circle cy="-44" r="5" fill="${col}" stroke="${INK}" stroke-width="2"/></svg>`;
const canvas = (d, h = d) => Object.assign(document.createElement('canvas'), { width: d, height: h }), halo = g => { g.shadowColor = '#ffffff'; g.shadowBlur = 5; };
/* Aircraft come from planes.js. With turning rotors, MapLibre calls render() only while such an aircraft is on screen. */
async function aircraftPicture(id, name, col, line, spin) {
  const d = spin ? 116 : 232, z = d / 88, c = canvas(d), g = c.getContext('2d', { willReadFrequently: true }), hub = hubs(name) || [], u = scaleOf(name) * z, at = s => s.replace('width="88" height="88"', `width="${d}" height="${d}"`); let body, blades, last = 0;
  const img = { width: d, height: d, data: new Uint8Array(d * d * 4), render() {
    const now = performance.now(); if (!body || last && (!spin || now - last < gap() - 5)) { if (spin) again(); return false; } last = now || 1;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, d, d); g.save(); halo(g); g.drawImage(body, 0, 0); g.restore();
    hub.forEach(([x, y, r, , dir], i) => { g.setTransform(1, 0, 0, 1, d / 2 + x * u, d / 2 + y * u); if (spin) { g.beginPath(); g.arc(0, 0, r * u, 0, 7); g.fillStyle = '#17324a1c'; g.fill(); } g.rotate((spin ? now * .24 * dir : 20) * Math.PI / 180); g.drawImage(blades[i], -d / 2, -d / 2); });
    img.data.set(g.getImageData(0, 0, d, d).data); if (spin) again(); return true;
  } };
  map.addImage(id, img, { pixelRatio: d / 58 }); blades = await Promise.all(hub.map((h, i) => picture(at(bladeSvg(name, i))))); body = await picture(at(planeSvg(name, col, line, SET, livery(col)))); map.triggerRepaint();
}
/* Rotors and flashing lights repaint the whole map, so a computer that paints slowly gets them in slow steps instead of lag. */
let asked = 0, cost = 0; const gap = () => cost > 40 ? 2000 : 33;
map.on('render', () => { const t = performance.now(); requestAnimationFrame(() => { cost = cost * .7 + (performance.now() - t) * .3; }); });
const again = () => { if (!asked) asked = setTimeout(() => { asked = 0; map.triggerRepaint(); }, gap()); };
function restyle() {                          // a style setting changed: new pictures under new names, old ones go
  look++; draw(); const old = [...made].filter(i => +i.split('|')[3] !== look);
  setTimeout(() => { for (const i of old) { made.delete(i); if (map.hasImage(i)) map.removeImage(i); } }, 1500);
}

/* ---- what goes on the map ---- */
const metres = ft => SET.units === 'air' ? num(ft) + ' ft' : num(ft * .3048) + ' m', pace = kn => SET.units === 'air' ? num(kn) + ' kn' : num(kn * 1.852) + ' km/h';
const wide = () => map.getZoom() < SET.shipzoom;   // zoomed out: ships are dots, one per few pixels
const age = x => Math.max(0, (clock() - (x.at || airAt)) / 1000), place = x => SET.glide ? ahead(x, age(x)) : [x.lon, x.lat];
/* on the screen where it is DRAWN: a moving thing is drawn ahead of its last report, which may already lie outside the screen */
const seen = x => { if (inside(x)) return true; if (!x.speed || x.lat < edge[0] - .3 || x.lat > edge[1] + .3 || x.lon < edge[2] - .6 || x.lon > edge[3] + .6) return false; const [lon, lat] = place(x); return inside({ lon, lat }); };
const fade = x => { const slow = x.kind === 'air' ? 20 : 360; return SET.fade ? Math.min(1, Math.max(.35, 1 - .65 * (age(x) - slow) / slow)) : 1; };
const feature = (x, f) => { const col = hue(x), line = x.mlat && col[0] !== '#' ? '#7c3aed' : INK; return point(f.at, { far: f.far, r: f.r, off: f.off || [0, 0], id: x.id, tag: f.tag || '', to: [0, f.under || 0], dot: !f.icon, dir: f.dir, pick: x.id === chosen, icon: f.icon ? iconId(f.icon, col, line) : '', tone: tone(x), op: fade(x) * (/^(air|sea)/.test(chosen) && x.id !== chosen && find(chosen) ? .6 : 1) }); };
const lineOf = (c, x) => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: c }, properties: { tone: tone(x), pick: x.id === chosen } });
const vector = x => { const p = place(x); return lineOf([p, ahead({ ...x, lon: p[0], lat: p[1], speed: x.speed * SET.ahead * 2 }, 30)], x); };
function trail(x) { const l = trails.get(x.id) || [], e = l[l.length - 1]; if (!e || e[0] !== x.lon || e[1] !== x.lat) l.push([x.lon, x.lat, x.at || airAt]); if (l.length > 900) l.shift(); trails.set(x.id, l); }
const path = x => { const l = (trails.get(x.id) || []).filter(p => p[2] > clock() - SET.back * 6e4).map(p => [p[0], p[1]]); return l.length > 1 && lineOf([...l, place(x)], x); };
const lines = { a: { v: [], tr: [], gh: [] }, s: { v: [], tr: [], gh: [] } };
function extras(k, l) {
  lines[k] = { v: SET.vec ? l.filter(x => x.speed > (k === 'a' ? 40 : .5) && x.course != null).map(vector) : [], tr: SET.tracks ? l.map(path).filter(Boolean) : [], gh: SET.ghost ? l.map(x => point([x.lon, x.lat], {})) : [] };
}
const sent = {}, put2 = (id, features) => {     // every setData costs a repaint, so nothing new means nothing sent
  const s = map.getSource(id); if (!s) return; const key = features.length ? JSON.stringify(features) : ''; if (key === (sent[id] || '')) return; sent[id] = key; s.setData({ type: 'FeatureCollection', features });
};
let crowds = 0, bubbles = [], seaShown = [], airShown = [], marksShown = [], moreAir = new Map(), moreSea = new Map(), airSpace = null, drawnAt = 0;
const was = { air: new Map(), sea: new Map(), z: { air: 0, sea: 0 } }, before = k => { const z = map.getZoom(); if (was.z[k] !== z) { was.z[k] = z; was[k] = new Map(); } return was[k]; };   // a new zoom starts afresh
const alsoHere = id => [...(moreAir.get(id) || []), ...(moreSea.get(id) || [])].map(find).filter(Boolean);
const bowTo = x => x.kind === 'sea' && !(x.speed >= .5) ? x.hdg : x.course;      // for the card: at rest the course is only drift
const direction = x => x.kind === 'sea' && x.lie && rests(x) ? x.lie.a : SET.dir === 'track' ? x.course ?? nose(x) : nose(x), DOT = 5, flatDot = p => [{ x: p.x, y: p.y, w: DOT, l: DOT, a: 0 }];
const above = (rects, y) => Math.max(...rects.map(r => y - r.y + (Math.abs(Math.sin(r.a * Math.PI / 180)) * r.w + Math.abs(Math.cos(r.a * Math.PI / 180)) * r.l) / 2));
const under = (rects, y) => Math.max(...rects.map(r => r.y - y + (Math.abs(Math.sin(r.a * Math.PI / 180)) * r.w + Math.abs(Math.cos(r.a * Math.PI / 180)) * r.l) / 2));
/* a name goes under its icon, and only where it covers nothing; returns its distance from the middle, or 0 */
function nameFits(space, key, p, down, id, up) {   // under the icon, or above it when `up` is given and there is no room below; returns the distance from the middle, or 0
  if (!SET.labels || !key) return 0; const { w, h } = plan(key);
  for (const d of up ? [down + 3, -(up + 3 + h)] : [down + 3]) { const r = [{ x: p.x, y: p.y + d + h / 2, w: w + 2, l: h, a: 0 }]; if (space.hit(r) != null || up && siteNames.hit(r) != null) continue; space.add(r, id); if (!up) siteNames.add(r, id); return d; }
  return 0;
}
let siteNames = new Space();                  // names of ships, airports and lights: those of aircraft keep clear of them
const tagId = (key, col = INK) => { const id = iconId('tag-' + key, col, ''); tags.set(id, clock()); return id; }, tags = new Map();   // altitudes change all the time: pictures of names not used for a minute are dropped
setInterval(() => { const old = clock() - 60000; for (const [id, at] of tags) if (at < old) { tags.delete(id); made.delete(id); if (map?.hasImage?.(id)) map.removeImage(id); } }, 20000);
function airTag(x, z) {                       // from zoom 8.5 a second line: type and altitude, with an arrow while climbing or going down
  const [lead, name] = split(x.name, x.reg), up = x.climb > 400 ? ' ↑' : x.climb < -400 ? ' ↓' : '', high = x.alt == null ? '' : x.alt <= 0 ? t().ground : (SET.units === 'air' ? num(Math.round(x.alt / 100) * 100) + ' ft' : num(Math.round(x.alt * .3048 / 100) * 100) + ' m') + up;
  return keyOf('air', name, [z >= 8.5 && x.type, (z >= 8.5 || SET.high) && high].filter(Boolean).join('  '), lead, x.id === chosen);
}
/* aircraft: in the air one size, on the ground close to their true size; one that would cover its neighbour gets smaller, then a dot */
function planeForms(x, at, p) {
  const key = shape(x), o = outline(key.slice(key.indexOf('-') + 1)), a = direction(x), z = map.getZoom(), down = x.alt != null && x.alt <= 0, r = o.metres / (perPixel(x.lat) * (o.body[1] - o.body[0]) * PX), sizes = down ? [[x.id === chosen ? 1 : .64, r], [.45, 0]] : [[1, r], [.74, 0]];
  const rects = ([far, r]) => { const k = sizeAt(z, airBase, far, r) * PX, part = (y0, y1, w) => { const [dx, dy] = turned(0, (y0 + y1) / 2 * k, a); return { x: p.x + dx, y: p.y + dy, w: w * k + 1, l: (y1 - y0) * k + 1, a }; }; return [part(...o.body), ...(o.wings ? [part(o.wings[0], o.wings[1], 2 * o.wings[2])] : [])]; };
  return { key, a, sizes, forms: [...sizes.map(rects), flatDot(p)] };
}
function drawAir(force) {
  if (document.hidden || !force && map.isMoving()) return; const twice = new Set(on.air ? air.map(a => a.id) : []); let v = [...(on.air ? air : []), ...(on.mlat ? mlat.filter(a => !twice.has(a.id)) : [])].filter(x => seen(x) && (x.alt || 0) <= SET.top && craftOk(x)); const groups = [];
  if (SET.group && map.getZoom() < 5 && v.length > 40) {
    const g = new Map(), one = []; for (const x of v) { if (x.id === chosen) { one.push(x); continue; } const p = map.project([x.lon, x.lat]), k = Math.floor(p.x / 64) + ':' + Math.floor(p.y / 64); (g.get(k) || g.set(k, []).get(k)).push(x); }
    for (const l of g.values()) if (l.length < 2) one.push(l[0]); else groups.push(point([l.reduce((s, x) => s + x.lon, 0) / l.length, l.reduce((s, x) => s + x.lat, 0) / l.length], { n: l.length })); v = one;
  }
  crowds = groups.length; const had = bubbles.length; bubbles = groups.map(g => g.geometry.coordinates); if (had || bubbles.length) drawPosts(); extras('a', v);
  const rank = x => (x.id === chosen ? 1e6 : 0) + (x.alt > 0 ? 1e3 : 0) + (outline(shape(x).replace(/^\w+-/, '')).metres || 0), old = before('air');
  const items = v.map(x => { const at = place(x), p = map.project(at); return { id: x.id, x, at, p, rank: rank(x), ...planeForms(x, at, p) }; }).sort((a, b) => b.rank - a.rank || (a.id < b.id ? -1 : 1)), { level, more, space } = arrange(items, old); was.air = level; moreAir = more; airSpace = space;
  const named = map.getZoom() >= 7, shown = items.filter(i => level.has(i.id)); airShown = shown.map(i => ({ id: i.id, level: level.get(i.id), rects: i.forms[level.get(i.id)] }));
  const z = map.getZoom(), planes = shown.map(i => { const n = level.get(i.id), [far, r] = i.sizes[n] || [1, 0], x = i.x, key = (named || x.id === chosen) && n < 2 && x.name ? airTag(x, z) : '', d = key ? nameFits(space, key, i.p, under(i.forms[n], i.p.y), i.id, above(i.forms[n], i.p.y)) : 0; return feature(x, { at: i.at, far, r, dir: i.a, icon: n < 2 && i.key, tag: d ? tagId(key, tone(x)) : '', under: d }); });
  const kind = (k, l) => { for (const f of l) f.properties.k = k; return l; };   // one source for all that moves each second: every source repaints the whole map as its tiles arrive
  put2('a', [...['tr', 'v', 'gh'].flatMap(k => kind(k, [...lines.s[k], ...lines.a[k]])), ...kind('g', groups), ...kind('sel', ring()), ...kind('a', planes)]);
}
const ring = () => { const x = find(chosen); return x && x.kind !== 'post' ? [point(place(x), { rad: x.kind === 'air' ? 30 : x.kind === 'sea' ? Math.max(18, vessel(x).half + 8) : 14 })] : []; };
function hullForms(x, p) {                    // the hull as drawn: antenna offset, then turned
  const v = vessel(x), a = direction(x), [dx, dy] = turned(v.off[0] * v.size, v.off[1] * v.size, a), known = x.hdg != null || x.course != null || !!x.lie;
  return { v, a, forms: [known ? [{ x: p.x + dx, y: p.y + dy, w: v.wide, l: v.long + 1, a }] : null, flatDot(p)] };
}
const step = (z, ...s) => { let i = 0; while (i < s.length - 2 && z > s[i + 1][0]) i++; const [[a, b], [c, d]] = [s[i], s[i + 1]]; return b + (d - b) * Math.min(1, Math.max(0, (z - a) / (c - a))); }, MARK = [[6, .5], [11, .75], [15, 1.05]];
const markSize = m => step(map.getZoom(), ...MARK) * SET.size / 100 * tall(m), tall = m => /field|port/.test(m.kind) ? .85 : m.range >= 14 ? 1 : .8;
/* big ships at rest: AIS sends their heading only every few minutes and not at all in the first picture, so use the one last heard at this berth, or else the way the hull fits in the water */
let berths = {}; try { berths = JSON.parse(get('berths')) || {}; } catch { /* starts empty */ }
let berthsNew = false; const away = (x, b) => Math.hypot((x.lon - b.lon) * Math.cos(x.lat * Math.PI / 180), x.lat - b.lat) * 111320;
setInterval(() => { if (!berthsNew) return; berthsNew = false; berths = Object.fromEntries(Object.entries(berths).filter(e => Date.now() - e[1].at < 432e5).sort((a, b) => b[1].at - a[1].at).slice(0, 1500)); put('berths', JSON.stringify(berths)); }, 20000);
let waters = {};                              // the water in this view, read once per move
function settle(list, z) {
  if (z < 11.5) return; let from = 0; const level = Math.min(14, Math.floor(z)), view = [...edge, z].join(), big = list.filter(x => x.long >= 100 && !(x.speed >= .5) && frame(x));
  for (const x of big) {
    if (x.hdg != null) { const b = berths[x.mmsi]; if (!b || b.a !== x.hdg || Date.now() - b.at > 6e5) { berths[x.mmsi] = { a: x.hdg, lon: +x.lon.toFixed(5), lat: +x.lat.toFixed(5), at: Date.now() }; berthsNew = true; } continue; }
    const b = berths[x.mmsi]; if (b && Date.now() - b.at < 432e5 && away(x, b) < 60) { x.lie = { a: b.a, lon: x.lon, lat: x.lat, level: 99 }; continue; }
    const same = x.lie && away(x, x.lie) < 40; if (same && (x.lie.level >= level || x.lie.view === view)) continue; if (from && performance.now() - from > 12 || !map.isSourceLoaded('openmaptiles')) break;      // never long enough to feel, the rest in the next second
    if (waters.view !== view) waters = { view, water: map.querySourceFeatures('openmaptiles', { sourceLayer: 'water' }).flatMap(f => f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : []) }; from ||= performance.now();
    const f = frame(x), m = x.long / 111320, whole = x.lat - m > edge[0] && x.lat + m < edge[1] && x.lon - 1.5 * m > edge[2] && x.lon + 1.5 * m < edge[3];      // at the rim of the map part of the water is not loaded: look again after the next move
    const by = big.filter(o => o.hdg != null && away(x, o) < 5000).map(o => o.hdg * Math.PI / 180), hint = by.length ? (Math.atan2(by.reduce((s, a) => s + Math.sin(a), 0), by.reduce((s, a) => s + Math.cos(a), 0)) * 180 / Math.PI + 360) % 360 : x.course ?? 0;      // ships at anchor swing together
    x.lie = { a: lie({ lon: x.lon, lat: x.lat, l: f.l, w: f.w, ahead: f.ahead, right: f.right }, waters.water, hint), lon: x.lon, lat: x.lat, level: whole ? level : 0, view };
  }
}
function drawSea(force) {
  if (document.hidden || !force && map.isMoving()) return; const now = clock(), c = map.getCanvas(), dot = wide(), z = map.getZoom(), W = c.clientWidth, H = c.clientHeight; drawnAt = z; for (const [k, s] of sea) if (s.at && now - s.at > 18e5) { sea.delete(k); trails.delete(k); }
  const p = find(chosen), size = x => (x === p ? 1e6 : 0) + (x.long || 0); let list = on.sea ? [...sea.values()].filter(s => s.lat != null && seen(s)) : [], space, near = [], shown = [];
  if (dot) { const l = thin(list, edge, W / 3, H / 3); if (p?.kind === 'sea' && on.sea && seen(p) && !l.includes(p)) l.unshift(p); shown = spread(l.map(x => ({ x, p: map.project([x.lon, x.lat]) })), DOT).map(i => feature(i.x, { at: [i.x.lon, i.x.lat], far: 1, r: 0, dir: 0 })); seaShown = shown.map(f => sea.get(f.properties.id)); moreSea = new Map(); space = new Space(); for (const i of shown) space.add(flatDot(map.project(i.geometry.coordinates)), i.properties.id); }
  else {
    list.forEach(enrich); list.sort((a, b) => size(b) - size(a) || a.mmsi - b.mmsi); settle(list, z); const old = before('sea'), items = list.map((x, i) => { const at = place(x), q = map.project(at), f = hullForms(x, q); if (i >= SET.shipmax) f.forms[0] = null; return { id: x.id, x, at, p: q, ...f }; }), got = arrange(items, old); was.sea = got.level; moreSea = got.more; space = got.space;
    const drawn = items.filter(i => got.level.has(i.id)); near = drawn.filter(i => got.level.get(i.id) === 0).map(i => i.x); seaShown = drawn.map(i => i.x); hulls = drawn.map(i => ({ id: i.id, rects: i.forms[got.level.get(i.id)] }));
    shown = () => drawn.map(i => { const full = got.level.get(i.id) === 0, key = full && i.x.name && (z >= 10 || i.id === chosen) ? keyOf('sea', nice(i.x.name), '', '', i.id === chosen) : '', d = key ? nameFits(space, key, i.p, under(i.forms[0], i.p.y), i.id) : 0; return feature(i.x, { at: i.at, far: i.v.far, r: i.v.r, off: i.v.off, dir: i.a, icon: full && i.v.key, tag: d ? tagId(key) : '', under: d }); });
  }
  if ((SET.marks || SET.spots) && z >= 5) loadPlaces();
  const lamps = SET.marks && z >= 6 ? thin([...(lights || []).filter(l => z >= 8.5 || l.range >= (z >= 7.5 ? 10 : 15)), ...(z >= 7.5 ? marks.values() : [])], edge, W / 24, H / 24) : [], sites = SET.spots ? spots.filter(s => z >= s.from && inside(s)) : [], all = [...lamps.sort((a, b) => (b.range || 0) - (a.range || 0)), ...sites]; const m = find(chosen); if (/mark|light|field|port/.test(m?.kind) && inside(m)) { if (all.includes(m)) all.splice(all.indexOf(m), 1); all.unshift(m); }
  marksShown = all.filter(m => { const q = map.project([m.lon, m.lat]), s = markSize(m), site = /field|port/.test(m.kind), r = [site ? { x: q.x, y: q.y, w: 20 * s, l: 20 * s, a: 0 } : { x: q.x, y: q.y - 20 * s, w: 18 * s, l: 48 * s, a: 0 }]; if (m.id !== chosen && space.hit(r, 1) != null) return false; space.add(r, m.id); m.spot = { r, q }; return true; });
  siteNames = new Space(); if (typeof shown === 'function') shown = shown();   // names come last: they give way to every icon
  put2('s', shown); near.forEach(trail); extras('s', near);
  put2('m', marksShown.map(m => { const site = /field|port/.test(m.kind), on = m.id === chosen, code = m.iata || m.icao, text = m.kind === 'field' ? z >= 7.5 || m.from <= 5 || on ? keyOf('field', code, z >= 9 ? m.city || '' : '', '', on) : '' : m.kind === 'port' ? z >= 8 || on ? keyOf('port', nice(m.name), '', '', on) : '' : (z >= 11.5 || on) && m.name ? keyOf('mark', nice(m.name), '', '', on) : '', d = nameFits(space, text, m.spot.q, site ? 10 * markSize(m) : 6, m.id); return point([m.lon, m.lat], { id: m.id, icon: site ? iconId('spot-' + m.kind, INK, INK) : iconId('mark-' + sight(m).look, INK, INK), o: site ? [0, 12] : [0, 7], tag: d ? tagId(text) : '', to: [0, d || 0], z: tall(m) }); })); shine();
}
let hulls = [];
/* airports, seaports, airline names and known ships: files made from our traffic API by make_traffic.py */
let spots = [], fields = new Map(), firms = {}, book = null, asking = null;
const read = async f => { try { return await (await fetch(f)).json(); } catch { return null; } };
function loadPlaces() {
  if (SET.marks && !lights && map.getZoom() >= 6) loadLights(); return asking ||= (async () => {
    const [a, p, f, v] = await Promise.all(['airports', 'ports', 'airlines', 'vessels'].map(n => read(`traffic/${n}.json`))); firms = f || {}; book = v;
    const A = (a || []).map(([lon, lat, icao, iata, name, city, cc, routes]) => ({ id: 'field:' + icao, kind: 'field', lon, lat, icao, iata, name, city, cc, routes, from: routes >= 3000 ? 5 : routes >= 500 ? 6.5 : routes >= 50 ? 8 : routes ? 9.5 : 11 })); fields = new Map(A.map(x => [x.icao, x]));
    spots = [...A.sort((x, y) => y.routes - x.routes), ...(p || []).map(([lon, lat, code, name, cc, rank, depth, takes]) => ({ id: 'port:' + code, kind: 'port', lon, lat, code, name, cc, rank, depth, takes, from: [12, 10.5, 9.5, 8.5, 7, 7][rank] })).sort((x, y) => y.rank - x.rank)]; draw(); card();
  })();
}
const plain = s => (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
function enrich(x) {                          // the register's true type and age, only when the name agrees: MMSI numbers get passed on
  if (!book || x.checked === x.name || !x.name) return; x.checked = x.name; const b = book[x.mmsi]; x.book = b && plain(b[0]) === plain(x.name) ? b : null; if (x.book && !x.long && b[7]) { x.long = b[7]; x.beam = b[8]; }
}
/* lights and buoys: the world list of lights (lh) and what stations report by AIS */
let lights = null;
async function loadLights() { lights = []; try { lights = (await (await fetch('lights.json')).json()).map(([lon, lat, name, light, period, range, height, text, flash, dark, note], i) => ({ id: 'light:' + i, kind: 'light', lon, lat, name, light, period, range, height, text, flash, dark, note })); drawSea(); } catch { lights = null; } }
function sight(m) {
  if (m.kind === 'light') return m.sight ||= { look: lookOf(m.text, m.light, m.range), light: m.light, name: m.light ? 'Light' : 'Beacon', tells: m.text };
  if (m.sight?.region !== SET.region || m.sight.code !== m.code) m.sight = { ...aisMark(m, SET.region), region: SET.region, code: m.code }; return m.sight;
}
const glows = m => { const s = sight(m); return burns(s.light, clock() / 1000 + (m.mmsi || m.lon * 100) % 7, m.period, m.flash && Math.max(m.flash, .35), m.dark); };
function shine() {
  if (document.hidden || map.isMoving()) return;
  put2('lit', SET.lights ? marksShown.flatMap(m => { if (/field|port/.test(m.kind)) return []; const c = glows(m); return c ? [point([m.lon, m.lat], { icon: iconId(`glow-${c}:${lampAt(sight(m).look)}`, INK, INK), o: [0, 7], z: tall(m) })] : []; }) : []);
}
function grid() {
  const F = [], n = SET.grid ? [1 / 60, 2 / 60, 5 / 60, 1 / 6, .5, 1, 2, 5, 10, 20].find(d => d * 256 * 2 ** map.getZoom() / 180 > 130) || 30 : 0, dm = (v, p, q) => { const m = Math.round(Math.abs(v) * 60); return `${Math.floor(m / 60)}°${String(m % 60).padStart(2, '0')}′${v < 0 ? q : p}`; };
  if (n) { const [s, N, w, e] = edge, at = map.unproject([4, 84]), add = (c, name, spot) => F.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: c }, properties: {} }, point(spot, { name }));
    for (let i = Math.ceil(w / n); i * n < e; i++) add([[i * n, s], [i * n, N]], dm(i * n, 'E', 'W'), [i * n, at.lat]); for (let i = Math.ceil(s / n); i * n < N; i++) add([[w, i * n], [e, i * n]], dm(i * n, 'N', 'S'), [at.lng, i * n]); }
  put2('grid', F);
}
const draw = () => { drawSea(); drawAir(); };   // ship lines go out with the aircraft ones
async function pull() {
  if (document.hidden || held) return setTimeout(pull, 1000);
  try {
    const r = await fetch('aircraft.json',{cache:'no-store',signal:AbortSignal.timeout(4000)});if(!r.ok)throw Error();const snap=await r.json();if(held)return setTimeout(pull,1000);
    const kept = chosen?.startsWith('air') && air.find(a => a.id === chosen); air = targets(snap); airAt = Date.now(); if (kept && airAt - kept.at < 6e4 && !air.some(a => a.id === chosen)) { kept.old = (airAt - kept.at) / 1000; air.push(kept); }   // one report without the chosen aircraft must not close its card
    airFail = false; for (const a of air) { a.at = airAt - (a.old || 0) * 1000; fill(a); trail(a); } if (Math.random() < .02) for (const [k, l] of trails) if (l[l.length - 1][2] < airAt - 18e5) trails.delete(k);
  } catch { airFail = true; if(Date.now()-airAt>60000)air=[]; }
  setTimeout(pull, airFail ? 5000 : map.getZoom() < 5 ? 5000 : 2000);
}
const LAN='http://127.0.0.1:8088/live/';
async function pullMlat() {
  if(!on.mlat||!window.liveLAN||window.DEMO)return setTimeout(pullMlat,2000);
  if (held) return setTimeout(pullMlat, 1000);
  try {
    const j = await (await fetch(LAN+'feed/mlat.json', { cache: 'no-store' })).json(); if (held) return setTimeout(pullMlat, 1000); const known = new Set(air.map(a => a.hex));   // ADS-B wins when both see it
    mlat = j.aircraft.filter(a => !known.has(a.hex)).map(a => ({ ...a, id: 'air:' + a.hex, kind: 'air', reg: kinds.get(a.hex)?.reg || '', type: kinds.get(a.hex)?.type || '', mlat: true })); mlatAt = j.at; mlat.forEach(trail);
  } catch { /* the chip shows the age */ }
  setTimeout(pullMlat, document.hidden ? 10000 : 2000);
}
async function updatePosts(){
 try{
   const stations=await (await fetch('stations.json',{cache:'no-store'})).json();
   posts=stations.flatMap(x=>{
    const pos=JSON.parse(localStorage.getItem('skyfeed.pos.'+x.id)||'null');
    if(!Array.isArray(pos)||pos.length!==2||!pos.every(Number.isFinite))return [];
    return [{id:'post:'+x.id,kind:'post',lat:pos[0],lon:pos[1],n:{air:1,mlat:0,sea:0,all:1}}]
   });postAt=Date.now();drawPosts()
 }catch{}
}
async function pullPosts(){await updatePosts();setTimeout(pullPosts,15000)}
window.skyRefresh=()=>{on.post=true;$('post').ariaPressed=true;face='pro';words();updatePosts()};
const kinds=new Map(Object.entries(window.db||{}));
async function askKind() {
  if(!window.liveLAN||window.DEMO)return;
  const x = !document.hidden && !held && [...(on.mlat ? mlat : []), ...(on.air ? air : [])].find(a => !a.type && !kinds.has(a.hex) && inside(a) && !a.cat?.startsWith('C'));
  if (x) { kinds.set(x.hex, {}); try { const r = await fetch(LAN+'api/plane/' + x.hex,{signal:AbortSignal.timeout(3500)}), p = r.ok && (await r.json())?.response?.aircraft; if (p) kinds.set(x.hex, { type: p.icao_type || '', reg: p.registration || '' }); } catch { skyNotice('LAN lookup unavailable · check host and CORS') } fill(x); }
  setTimeout(askKind, x ? 200 : 1500);
}
const fill = x => { const k = kinds.get(x.hex); if (k && !x.type) { x.type = k.type || ''; x.reg ||= k.reg || ''; } };
/* stations: neighbours closer than the size of their marks become one mark that counts them, so marks never lie on each other. 'about' stations have no known place, only the area they hear: a plain disc with the number, never a mast */
const postSize = p => p.about ? Math.min(26, 11 + Math.sqrt(p.n.all) * .8) : map.getZoom() >= 6 ? 18 : Math.min(12, 3 + Math.sqrt(p.n.all));
function gather() {
  const out = [], b = map.getBounds(), padX = (b.getEast() - b.getWest()) * .2 + .1, padY = (b.getNorth() - b.getSouth()) * .2 + .1, near = posts.filter(p => p.lat > b.getSouth() - padY && p.lat < b.getNorth() + padY && p.lon > b.getWest() - padX && p.lon < b.getEast() + padX);
  for (const p of near.sort((a, b) => !!b.about - !!a.about || b.n.all - a.n.all || a.lat - b.lat)) {
    const q = map.project([p.lon, p.lat]), me = { ...p, q, n: { ...p.n }, of: [p.id] }; let host = null, d0 = 1e9;
    for (const o of out) { const d = Math.hypot(o.q.x - q.x, o.q.y - q.y); if (d < postSize(o) + postSize(me) + 4 && d < d0) { host = o; d0 = d; } }
    if (!host) { me.r = postSize(me); out.push(me); continue; }
    for (const k of ['air', 'mlat', 'sea', 'all']) host.n[k] += p.n[k]; host.of.push(p.id); if (host.about && !p.about) host.sure = (host.sure || 0) + p.n.all;
  }
  return out;
}
function drawPosts() { const busy = bubbles.map(c => map.project(c)), free = p => !busy.some(b => Math.hypot(b.x - p.q.x, b.y - p.q.y) < p.r + 12); postShown = on.post && face === 'pro' ? gather() : [];   // a count under a group of aircraft would only be half readable
  map.getSource('p')?.setData({ type: 'FeatureCollection', features: on.post && face === 'pro' ? postShown.map(p => point([p.lon, p.lat], { id: p.id, r: p.r, about: !!p.about, text: p.about && free(p) ? num(p.n.all) : '', pick: !!chosen && p.of.includes(chosen), icon: iconId('post-mast', p.of.includes(chosen) ? PICK : '#15803d', INK), all: p.n.all })) : [] }); }
function busiest() {                          // the 10 degree square with most MLAT aircraft
  const g = new Map(); for (const a of mlat) { const k = Math.floor(a.lat / 10) + ',' + Math.floor(a.lon / 10); g.set(k, [...(g.get(k) || []), a]); }
  const best = [...g.values()].sort((a, b) => b.length - a.length)[0]; return best && [best.reduce((s, a) => s + a.lon, 0) / best.length, best.reduce((s, a) => s + a.lat, 0) / best.length];
}
function listen() {
  if(!on.sea||window.DEMO||ws&&ws.readyState<2)return;
  ws = new WebSocket('wss://stream.hpradar.com/ws1?mode=binary&zstd=1'); ws.binaryType = 'arraybuffer'; ws.onopen = tellBox;
  ws.onmessage = e => { if (held) return; try { ships(fzstd.decompress(new Uint8Array(e.data)), sea, fresh); for (const [k, m] of fresh) { m.id = 'mark:' + k; m.kind = 'mark'; marks.set(k, m); } fresh.clear(); seaAt = Date.now(); } catch (err) { console.warn('ship frame skipped', err.message); } };
  ws.onclose = () => {if(on.sea)setTimeout(listen,4000)};
}
const tellBox = () => ws?.readyState === 1 && ws.send('box:' + box().join(','));
function chip(k, at, n, fail, slow = 15, dead = 60) {
  if(!on[k]){$(k).className='';$(k).lastChild.textContent=t()[k]+' off';return}
  const s = at ? Math.max(0, Math.round((clock() - at) / 1000)) : null, state = s == null ? fail ? 'bad' : '' : s > dead ? 'bad' : s > slow ? 'slow' : 'ok';
  $(k).className = state; $(k).lastChild.textContent = `${t()[k]} ${state === 'ok' ? num(n) : state === 'bad' ? t().lost : state === 'slow' ? t().late(s) : t().wait}`;
}
const el = (n, p = {}, ...c) => { const e = Object.assign(document.createElement(n), p); e.append(...c); return e; };
async function learn(x) {
  if (x.kind === 'mark' || x.kind === 'light' || x.kind === 'port' || x.kind === 'post') return; await loadPlaces();
  if (facts.has(x.id)) return; const f = {}; facts.set(x.id, f); const j = async u => {if(!window.liveLAN||window.DEMO)return null; try { const r = await fetch(LAN+'api/' + u,{signal:AbortSignal.timeout(4000)}); return r.ok ? await r.json() : null; } catch { return null; } };
  if (x.kind === 'field') { const j2 = await j('field/' + x.icao); f.links = (j2?.top_connections || []).map(c => fields.get(c.code)).filter(Boolean).slice(0, 12); f.reach = j2?.destinations; way(); return card(); }
  if (x.kind === 'air') {
    const [p, r] = await Promise.all([j('plane/' + x.hex), x.name ? j('route/' + encodeURIComponent(x.name)) : null]); f.model = p?.response?.aircraft?.model;
    const codes = (r?.airport_codes || '').split('-').filter(c => /^[A-Z]{4}$/.test(c));
    f.stops = codes.map(c => fields.get(c)); if (codes.length > 1) f.way = codes.map(c => fields.get(c)?.city || fields.get(c)?.name || c).join(' to '); if (f.stops.length < 2 || f.stops.some(s => !s)) f.stops = null; way();
  } else { const s = await j('ship/' + x.mmsi); f.size = s?.length_m ? `${s.length_m} × ${s.beam_m} m` : ''; if (!x.name && s?.name) x.name = s.name; }
  card();
}
/* a light touch: the thing under the pointer gets a ring and a name */
function hover() {
  if (!matchMedia('(hover: hover)').matches) return; const tip = $('tip'); let last = 0;
  map.on('mousemove', e => { const now = performance.now(); if (now - last < 60 || map.isMoving()) return; last = now; const p = e.point, far = f => { const q = map.project(f.geometry.coordinates); return Math.hypot(q.x - p.x, q.y - p.y); };
    const f = map.queryRenderedFeatures([[p.x - 6, p.y - 6], [p.x + 6, p.y + 6]], { layers: ['a', 'adot', 's', 'sdot', 'm'] }).sort((a, b) => far(a) - far(b))[0], x = f && find(f.properties.id); tip.hidden = !x; if (!x) return;
    const b = badges(x); tip.replaceChildren(el('b', { textContent: label(x) }), el('span', { textContent: brief(x) }), ...(b.length ? [el('span', { className: 'whose' }, ...b)] : []), ...(alsoHere(x.id).length ? [el('span', { textContent: `and ${alsoHere(x.id).length} more here` })] : [])); const q = map.project(place(x)); tip.style.transform = `translate(${Math.min(q.x + 26, innerWidth - tip.offsetWidth - 8)}px, ${Math.max(8, q.y - 22)}px)`; });
  map.on('movestart', () => { tip.hidden = true; }); map.getCanvas().addEventListener('mouseleave', () => { tip.hidden = true; });
}
const country = c => { try { return c ? new Intl.DisplayNames('en', { type: 'region' }).of(c) : ''; } catch { return c; } };
const brief = x => x.kind === 'field' ? [x.city, country(x.cc)].filter(Boolean).join(', ') : x.kind === 'port' ? 'Seaport, ' + country(x.cc) : x.kind === 'air' ? [x.type, x.alt == null ? '' : x.alt <= 0 ? t().ground : metres(x.alt), x.speed == null ? '' : pace(x.speed)].filter(Boolean).join(', ') : x.kind === 'sea' ? [t().kinds[shipKind(x.shiptype)], x.long ? x.long + ' m' : '', x.speed == null ? '' : x.speed < .5 ? t().still : pace(x.speed)].filter(Boolean).join(', ') : sight(x).light ? saying(sight(x).light, x.period) : sight(x).name;
/* pictures on the card: our own drawing of that very type */
const make = m => m && m.replace(/\b[A-Z]{4,}\b/g, w => w[0] + w.slice(1).toLowerCase());      // BOEING 737-800 reads Boeing 737-800
function title(x) { if (x.kind !== 'air') return [nice(label(x))]; const [line, number] = split(label(x), x.reg || ''); return line ? [el('span', { className: 'code', textContent: line }), ' ' + number] : [number]; }
function portrait(x) {
  const pic = el('div', { className: 'pic ' + x.kind }), draw = (svg, name) => { const d = el('div', { className: name }); d.innerHTML = svg; pic.append(d); };
  if (x.kind === 'air') { const k = shape(x).split('-')[1], h = hue(x), blades = (hubs(k) || []).map((b, i) => `<g transform="translate(${b[0]} ${b[1]}) rotate(20)">${/<g[^>]*>(.*)<\/g><\/svg>/.exec(bladeSvg(k, i))[1]}</g>`).join(''); draw(planeSvg(k, h, INK, { w: .55 }, livery(h)).replace('</g></svg>', blades + '</g></svg>'), 'plane'); }
  else if (x.kind === 'sea') { const k = shipShape(x), f = frame(x); draw(shipSvg(k, dossier(x)?.hull || FLEET[k][0], INK, f ? Math.min(9, Math.max(2, f.ratio)) : FLEET[k][4], {}, 3, !f || f.l < 210, f?.l, dossier(x) || undefined).replace('viewBox="-34 -80 68 160"', 'viewBox="-26 -54 52 108"').replace(' stroke-linejoin', ` style="--s:${Math.min(1, (f ? Math.min(9, Math.max(2, f.ratio)) : FLEET[k][4]) / 2.75).toFixed(2)}" stroke-linejoin`), 'hull'); }
  else { const s = sight(x); draw(markSvg(s.look), 'mark'); draw(glowSvg(LAMP[/[WRGYBV]$/.exec(s.look)?.[0]] || LAMP.W, lampAt(s.look)), 'glow'); }
  return pic;
}
setInterval(() => { const x = find(chosen), g = $('card').querySelector('.glow'); if (g && /mark|light/.test(x?.kind)) g.style.opacity = glows(x) ? 1 : 0; }, 100);
function standing(x, c, T) {                  // the card of a buoy or a light
  const s = sight(x), say = saying(s.light, x.period), rows = [x.range ? ['Seen from', SET.units === 'air' ? x.range + ' nm' : num(x.range * 1.852) + ' km'] : null, x.height ? ['Light height', SET.units === 'air' ? num(x.height * 3.281) + ' ft' : num(x.height) + ' m'] : null].filter(Boolean);
  c.append(el('p', { className: 'soft', textContent: s.name })); if (say) c.append(el('p', { className: 'way', textContent: say })); if (s.tells) c.append(el('p', { textContent: s.tells })); if (rows.length) c.append(el('dl', {}, ...rows.flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })])));
  if (x.kind === 'mark' && say) c.append(el('p', { className: 'soft', textContent: 'The usual rhythm for this kind of mark. AIS does not send the real one.' })); if (x.kind === 'light' && x.note) c.append(el('p', { className: 'soft', textContent: x.note }));
  if (face === 'pro') c.append(el('dl', { className: 'more' }, ...[['Code', s.light], ['MMSI', x.mmsi], [T.pos, `${x.lat.toFixed(4)}, ${x.lon.toFixed(4)}`], ['Source', x.kind === 'light' ? 'List of Lights' : 'AIS']].filter(r => r[1]).flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })])));
}
/* the route of the chosen aircraft, or where the chosen airport flies to */
const KM = 6371, rad = d => d * Math.PI / 180, apart = (a, b) => 2 * KM * Math.asin(Math.sqrt(Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2));
function arc(a, b) {                          // great circle; the longitude runs on past 180 so the line does not jump
  const d = apart(a, b) / KM, out = []; if (d < 1e-6) return [[a.lon, a.lat], [b.lon, b.lat]]; let last = a.lon;
  for (let i = 0; i <= 48; i++) { const f = i / 48, p = Math.sin((1 - f) * d) / Math.sin(d), q = Math.sin(f * d) / Math.sin(d), v = [a, b].map(s => [Math.cos(rad(s.lat)) * Math.cos(rad(s.lon)), Math.cos(rad(s.lat)) * Math.sin(rad(s.lon)), Math.sin(rad(s.lat))]), [x, y, z] = [0, 1, 2].map(k => p * v[0][k] + q * v[1][k]); let lon = Math.atan2(y, x) * 180 / Math.PI; while (lon - last > 180) lon -= 360; while (lon - last < -180) lon += 360; last = lon; out.push([lon, Math.atan2(z, Math.hypot(x, y)) * 180 / Math.PI]); } return out;
}
function leg(x, stops) {                      // the listed leg this aircraft is really on, or null: routes go by call sign and can be out of date
  if (!stops) return null; let best = null; for (let i = 0; i < stops.length - 1; i++) { const [a, b] = [stops[i], stops[i + 1]], whole = apart(a, b), gone = apart(a, x), left = apart(x, b), extra = gone + left - whole; if (whole > 1 && (!best || extra < best.extra)) best = { a, b, whole, gone, left, extra }; }
  if (!best || best.extra > 150 + best.whole * .15) return null; const { a, b, left, gone } = best;
  if (x.course != null && x.speed > 100 && left > 150 && gone > 150) { const to = Math.atan2((b.lon - x.lon + 540) % 360 - 180, (b.lat - x.lat) / Math.cos(rad(x.lat))) * 180 / Math.PI; if (Math.abs((x.course - to + 900) % 360 - 180) > 100) return null; }
  return best;
}
function way() {
  const x = find(chosen), f = x && facts.get(x.id), l = x?.kind === 'air' && leg(x, f?.stops), line = (a, b, w, op) => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: arc(a, b) }, properties: { tone: x.kind === 'air' ? tone(x) : INK, w, op } });
  put2('way', l ? [line(l.a, l.b, 2.6, .75)] : x?.kind === 'field' && f?.links ? f.links.map(b => line(x, b, 1.6, .55)) : []);
}
const firm = x => { const k = /^([A-Z]{3})\d/.exec(x.name || '')?.[1]; return k && (x.reg || '').replace(/-/g, '') !== x.name ? firms[k]?.[0] || '' : ''; }, long = km => SET.units === 'air' ? num(km / 1.852) + ' nm' : num(km) + ' km';
function flight(x, f, c, T) {
  c.append(el('p', { className: 'way', textContent: f.way || T.noroute })); const l = leg(x, f.stops); if (!l) { if (f.stops) c.append(el('p', { className: 'soft', textContent: 'Listed for this call sign, but the aircraft is not on that route now.' })); return; }
  const part = Math.min(1, Math.max(0, l.gone / (l.gone + l.left))), min = x.speed > 150 && x.alt > 0 ? l.left / (x.speed * 1.852) * 60 : 0, bar = el('div', { className: 'bar' }, el('b', { textContent: l.a.iata || l.a.icao }), el('i', {}), el('b', { textContent: l.b.iata || l.b.icao })); bar.children[1].style.setProperty('--p', Math.round(part * 100) + '%');
  c.append(bar, el('p', { className: 'soft', textContent: `${long(l.left)} to go${min ? `, about ${min < 60 ? Math.max(1, Math.round(min)) + ' min' : Math.floor(min / 60) + ' h ' + String(Math.round(min % 60 / 5) * 5 % 60).padStart(2, '0')} at this speed` : ''}` }));
}
function voyage(x, c, T) {
  const slow = x.speed != null && x.speed < .5, port = spots.filter(s => s.kind === 'port' && s.rank && Math.abs(s.lat - x.lat) < .3).map(s => [apart(s, x), s]).sort((a, b) => a[0] - b[0])[0], b = x.book;
  if (slow || port?.[0] < 25) c.append(el('p', { className: 'way', textContent: (slow ? T.still : 'Under way') + (port?.[0] < 25 ? `, ${long(port[0])} from ${port[1].name}` : '') }));
  const facts = b && [b[4] ? num(b[4]) + ' containers (TEU)' : '', b[3] ? num(b[3]) + ' t deadweight' : '', b[5] ? 'built ' + b[5] : '', b[6]].filter(Boolean).join(', '); if (facts) c.append(el('p', { textContent: facts })); const real = dossier(x); if (real) { const p = newest(real); c.append(el('p', { className: 'soft', textContent: !p ? `Drawn from its published dimensions and an aerial photo${real.approved ? '' : ', not checked yet'}.` : `Drawn after photos of ${real.sister ? 'a sister ship' : 'this very ship'}${real.approved ? '' : ', not checked yet'}. Newest: ${p.by}, ${p.licence}, ${p.date.slice(0, 4)}.` })); } if (frame(x)?.odd) c.append(el('p', { className: 'soft', textContent: `The ship reports a width of ${x.beam} m, unlikely for its length. It is drawn with a usual width.` })); if (x.hdg == null && slow) c.append(el('p', { className: 'soft', textContent: 'No heading received yet: the direction drawn is an estimate.' }));
}
function site(x, c) {
  const dl = rows => c.append(el('dl', {}, ...rows.filter(r => r[1]).flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })])));
  if (x.kind === 'field') { const f = facts.get(x.id) || {}; dl([['Known routes', num(x.routes)], ['Airports linked', f.reach && num(f.reach)]]); if (f.links?.length) c.append(el('p', { className: 'soft', textContent: 'Most flown: ' + f.links.slice(0, 6).map(l => l.city || l.name).join(', ') })); return; }
  const here = [...sea.values()].filter(s => s.lat != null && Math.abs(s.lat - x.lat) < .1 && apart(s, x) < 10); dl([['Ships within 10 km', num(here.length)], ['Under way', num(here.filter(s => s.speed >= .5).length)], ['Channel', x.depth ? num(x.depth) + ' m' : '']]);
}
/* flag, country and the owner's logo */
const fleetOf = x => x.kind === 'air' ? firm(x) ? x.name.slice(0, 3) : '' : shipLine(x, shipShape(x)), flagPic = cc => !["AE", "AU", "CA", "CN", "DE", "FR", "GB", "HK", "ID", "IN", "JP", "KH", "KR", "KZ", "LA", "MO", "MY", "NL", "NZ", "PH", "QA", "RU", "SG", "TH", "TR", "TW", "US", "VN"].includes(cc)?el('span',{className:'soft',textContent:cc}):el('img', { className: 'flag', src: `flags/${cc}.svg`, alt: country(cc), width: 24, height: 16 });
function whose(x) {
  const cc = countryOf(x), k = fleetOf(x), logo = logoOf(k), side = x.kind === 'air' && !logo ? sideOf(k, x.type) : ''; if (!cc && !logo && !side) return null; const d = el('div', { className: 'whose' });
  if (cc) d.append(flagPic(cc), el('span', { textContent: country(cc) })); if (logo || side) d.append(el('img', { className: logo ? 'logo' : 'side', src: logo || side, alt: x.kind === 'air' ? firm(x) : '' })); return d;
}
const badges = x => { const cc = countryOf(x), k = fleetOf(x), logo = logoOf(k), side = x.kind === 'air' && !logo ? sideOf(k, x.type) : ''; return [cc && flagPic(cc), (side || logo) && el('img', { className: side ? 'side' : 'logo', src: side || logo, alt: '' })].filter(Boolean); };
const others = (x, c) => { const l = alsoHere(x.id); if (l.length) c.append(el('p', { className: 'soft', textContent: `Also here, too close to draw: ${l.length}` }), el('div', { className: 'also' }, ...l.slice(0, 6).map(o => el('button', { textContent: label(o), onclick: () => pick(o.id) })))); };
const TRADE = { container: 'Container ship', bulk: 'Bulk carrier', general: 'General cargo ship', mpp: 'Multipurpose ship', tanker: 'Tanker', gas: 'Gas carrier', pctc: 'Car carrier' };
let shown = '';
function card() {                             // rebuilt only when something in it changed, and the close button itself stays, so a click never misses it
  const x = find(chosen), box = $('card'), c = el('div'), done = () => { if (c.innerHTML !== shown) { shown = c.innerHTML; const x = box.firstChild; if (!x) box.append(...c.childNodes); else { while (x.nextSibling) x.nextSibling.remove(); c.firstChild.remove(); box.append(...c.childNodes); } } box.hidden = false; }; if (!x) { box.hidden = true; return; } const T = t();
  if (x.kind === 'post') {
    const n = x.n, sum = n.all; c.replaceChildren(el('button', { className: 'x', textContent: '×', ariaLabel: T.close, onclick: () => pick(null) }), el('h1', { textContent: T.posts(num(sum)) }), el('p', { className: 'soft', textContent: x.about ? `${x.sure ? num(n.all - x.sure) + ' of them are' : 'They are'} somewhere in this area: we know what they hear, not where they stand.` : T.postsub }),
      el('dl', {}, ...['air', 'mlat', 'sea'].flatMap(k => [el('dt', { textContent: T.cap[k] }), el('dd', { textContent: num(n[k]) })]))); done(); return;
  }
  if (x.kind === 'mark' || x.kind === 'light') { c.replaceChildren(el('button', { className: 'x', textContent: '×', ariaLabel: T.close, onclick: () => pick(null) }), portrait(x), el('h1', { textContent: x.name || sight(x).name })); standing(x, c, T); done(); return; }
  if (x.kind === 'field' || x.kind === 'port') { c.replaceChildren(el('button', { className: 'x', textContent: '×', ariaLabel: T.close, onclick: () => pick(null) }), el('h1', { textContent: x.name }), el('p', { className: 'soft', textContent: x.kind === 'field' ? [x.city, country(x.cc), [x.iata, x.icao].filter(Boolean).join('/')].filter(Boolean).join(', ') : brief(x) })); site(x, c); others(x, c); done(); return; }
  const f = facts.get(x.id) || {}, plane = x.kind === 'air', badge = whose(x);
  const sub = plane ? [firm(x), make(f.model) || x.type || T.plane, x.reg].filter(Boolean).join(', ') : [x.book?.[2] && !/^(Cargo|Tanker)$/.test(x.book[2]) ? x.book[2] : dossier(x) || /^(gas|pctc)$/.test(shipShape(x)) ? TRADE[shipShape(x)] : T.kinds[shipKind(x.shiptype)], x.long && x.beam ? frame(x)?.odd ? `${x.long} m long` : `${x.long} × ${x.beam} m` : f.size].filter(Boolean).join(', ');
  const cells = [plane ? [T.height, x.alt == null ? 'n/a' : x.alt <= 0 ? T.ground : metres(x.alt)] : null, [T.speed, x.speed == null ? 'n/a' : pace(x.speed)], [T.dir, bowTo(x) == null ? 'n/a' : T.dirs[Math.round(bowTo(x) / 45) % 8]]].filter(Boolean);
  c.replaceChildren(el('button', { className: 'x', textContent: '×', ariaLabel: T.close, onclick: () => pick(null) }), portrait(x), el('h1', {}, ...title(x)), el('p', { className: 'soft', textContent: sub }), ...(badge ? [badge] : []));
  if (plane) flight(x, f, c, T); else voyage(x, c, T);
  c.append(el('dl', {}, ...cells.flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })])));
  c.append(el('button', { className: 'go', textContent: follow ? 'Stop following' : 'Follow', ariaPressed: follow, onclick: () => { follow = !follow; card(); if (follow) map.easeTo({ center: place(x), offset: freeStrip(), zoom: Math.max(map.getZoom(), plane ? 9 : 13), duration: 700 }); } }));
  others(x, c); if (x.mlat) c.append(el('p', { className: 'soft', textContent: T.mlatsay(x.by ?? '?', num(x.off ?? 0)) }));
  if (face === 'pro') { const more = (plane ? [['ICAO', x.hex.toUpperCase()], [T.type, x.type], [T.climb, x.climb == null ? '' : `${num(x.climb)} ft/min`]] : [['MMSI', x.mmsi], [T.call, x.call]]).concat([[T.pos, `${x.lat.toFixed(4)}, ${x.lon.toFixed(4)}`]]).filter(r => r[1]); c.append(el('dl', { className: 'more' }, ...more.flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })]))); }
  done();
}
/* on a phone the card covers the lower half: aim at the middle of what is left between the search box and the card */
const freeStrip = () => { const c = $('card').getBoundingClientRect(); if (innerWidth > 760 || !c.height) return [0, 0]; const top = $('q').getBoundingClientRect().bottom; return [0, Math.round((top + c.top) / 2 - innerHeight / 2)]; };
function pick(id, fly) { chosen = id; way(); follow = false; const x = find(id); if (x) learn(x); card(); if (x && fly) map.flyTo({ center: [x.lon, x.lat], offset: freeStrip(), zoom: Math.max(map.getZoom(), 8) }); draw(); drawPosts(); tick(); }
function row(x) { return el('button', { onclick: () => { $('hits').hidden = true; $('q').value = ''; pick(x.id, true); } }, ...(countryOf(x) ? [flagPic(countryOf(x))] : []), el('span', { textContent: label(x) }), el('small', { textContent: x.kind === 'air' ? x.type || t().plane : x.kind === 'sea' ? t().kinds[shipKind(x.shiptype)] : /field|port/.test(x.kind) ? x.kind === 'field' ? 'Airport' : 'Seaport' : sight(x).name })); }
function hits() {
  const q = $('q').value.trim().toUpperCase(), h = $('hits'); if (q.length < 2) { h.hidden = true; return; }
  const m = [...all(), ...spots, ...marks.values(), ...(lights || [])].filter(x => x.kind === 'field' && (x.iata === q || x.icao === q || plain(x.city) === plain(q)) || [x.name, x.reg, x.hex?.toUpperCase(), String(x.mmsi || '')].some(v => v && v.toUpperCase().includes(q))).slice(0, 12);
  h.replaceChildren(...(m.length ? m.map(x => el('li', {}, row(x))) : [el('li', { className: 'none', textContent: t().none })])); h.hidden = false;
}
function list() { const hide = face !== 'pro' || !$('set').hidden; $('list').hidden = hide; if (hide) return; const v = [...(on.air ? air : []), ...(on.mlat ? mlat : []), ...seaShown].filter(x => inside(x) && (x.kind !== 'air' || craftOk(x))).sort((a, b) => (b.kind === 'air') - (a.kind === 'air') || (b.name ? 1 : 0) - (a.name ? 1 : 0) || a.name.localeCompare(b.name)); $('listname').textContent = t().list(num(v.length)); const top = $('rows').scrollTop; $('rows').replaceChildren(...v.slice(0, 200).map(row)); $('rows').scrollTop = top; }
function words() {
  $('post').hidden = face !== 'pro';   // stations belong to the full face (owner, 28 Dec 2026)
  document.documentElement.lang = lang; $('q').placeholder = $('q').ariaLabel = t().find; $('note').textContent = t().note; $('gear').textContent = t().settings; panel();
  for (const b of $('face').children) { b.textContent = t()[b.dataset.v]; b.ariaPressed = b.dataset.v === face; } tick(); card(); list();
}
function tick() { chip('air', airAt, air.filter(x => inside(x) && craftOk(x)).length, airFail); chip('sea', seaAt, seaCount(), false);
  const near = mlat.filter(x => inside(x) && craftOk(x)).length; chip('mlat', mlatAt, near, false, 30, 120); chip('post', postAt, posts.filter(inside).reduce((n, p) => n + p.n.all, 0), false, 180, 600);
  $('jump').hidden = !(on.mlat && !near && mlat.length && !chosen); $('jump').textContent = t().jump(num(mlat.length)); }
const crafts = () => { for (const b of $('craft').children) b.ariaPressed = b.dataset.v === craft; }; crafts();
$('craft').onclick = e => { if (e.target.dataset.v) { craft = e.target.dataset.v; put('craft', craft); crafts(); if (!on.air) $('air').click(); draw(); tick(); list(); } };
$('face').onclick = e => { if (e.target.dataset.v) { face = e.target.dataset.v; put('face', face); if (face !== 'pro' && chosen?.startsWith('post')) chosen = null; words(); drawPosts(); } };
for (const k of ['air', 'mlat', 'sea', 'post']) { $(k).ariaPressed = on[k]; $(k).onclick = () => {
 if(window.DEMO&&(k==='mlat'||k==='sea')){skyNotice('Preview · Sample ADS-B only');return}
 if(k==='mlat'&&!window.liveLAN){skyNotice('MLAT requires HPRadar LAN in Skyfeed.');return}
 if(k==='sea'&&!on.sea&&!confirm('Connect to stream.hpradar.com for AIS and send the map viewport?'))return;
 on[k]=!on[k];if(k==='sea'){if(on.sea)listen();else {ws?.close();sea.clear();seaAt=0;}} put('on-' + k, on[k] ? 1 : 0); $(k).ariaPressed = on[k]; draw(); drawPosts(); tick(); list(); }; }
$('jump').onclick = () => { const p = busiest(); if (p) map.flyTo({ center: p, zoom: 5.5 }); };
$('q').oninput = hits; $('q').onkeydown = e => { if (e.key === 'Escape') { $('hits').hidden = true; } if (e.key === 'Enter') $('hits').querySelector('button')?.click(); };
map.on('load', () => {
  if (innerWidth < 760) document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
  readEdge();
  map.on('styleimagemissing', e => need(e.id));
  for (const id of ['way', 'grid', 'lit', 'm', 's', 'a']) map.addSource(id, { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, tolerance: 0, buffer: 32 });
  map.addSource('isles', { type: 'geojson', data: { type: 'FeatureCollection', features: [point([112.0, 16.4], { n: 'Hoang Sa (Paracel) Islands\n(Vietnam)' }), point([113.8, 9.6], { n: 'Truong Sa (Spratly) Islands\n(Vietnam)' })] } });
  const font = ['Noto Sans Regular'];
  map.addLayer({ id: 'isles', type: 'symbol', source: 'isles', layout: { 'text-field': ['get', 'n'], 'text-font': font, 'text-size': 13, 'text-allow-overlap': true }, paint: { 'text-color': '#48647a', 'text-halo-color': HALO, 'text-halo-width': 1.5 } });
  map.addSource('p', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({ id: 'p', type: 'circle', source: 'p', paint: { 'circle-radius': ['case', ['get', 'about'], ['get', 'r'], ['min', 12, ['+', 3, ['sqrt', ['get', 'all']]]]], 'circle-color': ['case', ['get', 'pick'], '#a3195b', '#15803d'], 'circle-opacity': ['case', ['get', 'about'], .12, .25], 'circle-stroke-opacity': ['case', ['get', 'about'], .45, 1], 'circle-stroke-color': ['case', ['get', 'pick'], '#a3195b', '#15803d'], 'circle-stroke-width': 1.5 } });
  const sym = { 'icon-image': ['get', 'icon'], 'icon-rotate': ['get', 'dir'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-padding': 0 }, faded = { 'icon-opacity': ['get', 'op'] };
  const words = { 'icon-image': ['get', 'tag'], 'icon-anchor': 'top', 'icon-offset': ['get', 'to'], 'icon-allow-overlap': true }, clear = { 'icon-opacity': ['max', ['get', 'op'], .75] };   // our own placing keeps names apart; names of the base map give way
  const row = (id, type, source, o) => map.addLayer({ id, type, source, ...o }), isLine = ['==', ['geometry-type'], 'LineString'], only = k => ['==', ['get', 'k'], k];
  row('grid', 'line', 'grid', { filter: isLine, paint: { 'line-color': '#48647a', 'line-opacity': .25, 'line-width': 1 } });
  row('gridname', 'symbol', 'grid', { filter: ['!', isLine], layout: { 'text-field': ['get', 'name'], 'text-font': font, 'text-size': 12, 'text-anchor': 'bottom-left' }, paint: { 'text-color': '#48647a', 'text-halo-color': HALO, 'text-halo-width': 1 } });
  row('way', 'line', 'way', { layout: { 'line-cap': 'round' }, paint: { 'line-color': ['get', 'tone'], 'line-width': ['get', 'w'], 'line-opacity': ['get', 'op'], 'line-dasharray': [1, 2.4] } });
  row('tr', 'line', 'a', { filter: only('tr'), paint: { 'line-color': ['get', 'tone'], 'line-width': ['case', ['get', 'pick'], 2.5, 1.4], 'line-opacity': ['case', ['get', 'pick'], .85, .35] } });
  row('v', 'line', 'a', { filter: only('v'), paint: { 'line-color': ['get', 'tone'], 'line-width': 1.4, 'line-opacity': .6 } });
  row('gh', 'circle', 'a', { filter: only('gh'), paint: { 'circle-radius': 3, 'circle-color': HALO, 'circle-stroke-color': INK, 'circle-stroke-width': 1.2 } });
  row('sel', 'circle', 'a', { filter: only('sel'), paint: { 'circle-radius': ['get', 'rad'], 'circle-color': PICK, 'circle-opacity': .1, 'circle-stroke-color': PICK, 'circle-stroke-width': 2.5 } });
  row('sdot', 'circle', 's', { filter: ['get', 'dot'], paint: { 'circle-radius': ['case', ['get', 'pick'], 5, 2], 'circle-color': ['get', 'tone'], 'circle-opacity': .85 } });
  row('s', 'symbol', 's', { filter: ['!', ['get', 'dot']], layout: { ...sym, 'icon-offset': ['get', 'off'] }, paint: faded });
  const stand = { 'icon-image': ['get', 'icon'], 'icon-anchor': 'bottom', 'icon-offset': ['get', 'o'], 'icon-allow-overlap': true, 'icon-ignore-placement': true };
  row('m', 'symbol', 'm', { minzoom: 5, layout: stand }); row('lit', 'symbol', 'lit', { minzoom: 6, layout: stand });
  row('mname', 'symbol', 'm', { minzoom: 5, layout: words });
  row('about', 'symbol', 'p', { filter: ['get', 'about'], layout: { 'text-field': ['get', 'text'], 'text-font': font, 'text-size': 13, 'text-allow-overlap': true, 'text-ignore-placement': true }, paint: { 'text-color': '#14532d', 'text-halo-color': '#f6fafb', 'text-halo-width': 1.4 } });
  row('mast', 'symbol', 'p', { minzoom: 6, filter: ['!', ['get', 'about']], layout: { ...stand, 'icon-offset': [0, 6], 'icon-size': .8 } });
  row('sname', 'symbol', 's', { layout: words, paint: clear });
  row('g', 'circle', 'a', { filter: only('g'), paint: { 'circle-radius': ['step', ['get', 'n'], 14, 10, 17, 100, 21], 'circle-color': HALO, 'circle-stroke-color': INK, 'circle-stroke-width': 1.5 } });
  row('gn', 'symbol', 'a', { filter: only('g'), layout: { 'text-field': ['to-string', ['get', 'n']], 'text-font': font, 'text-size': 13, 'text-allow-overlap': true }, paint: { 'text-color': INK } });
  row('adot', 'circle', 'a', { filter: ['all', only('a'), ['get', 'dot']], paint: { 'circle-radius': 2.2, 'circle-color': ['get', 'tone'], 'circle-stroke-color': INK, 'circle-stroke-width': .6 } });
  row('a', 'symbol', 'a', { filter: ['all', only('a'), ['!', ['get', 'dot']]], layout: sym, paint: faded });
  row('aname', 'symbol', 'a', { filter: only('a'), layout: words, paint: clear }); apply();
  /* following moves the map each second, which would cut a drag short and turn it into a click: hold still while a button or finger is down, and stop following once it moves */
  let press = null, moved = false; const face0 = map.getCanvasContainer(); face0.addEventListener('pointerdown', e => { press = [e.clientX, e.clientY]; moved = false; if (follow) map.stop(); }, true);
  addEventListener('pointermove', e => { if (press && !moved && Math.hypot(e.clientX - press[0], e.clientY - press[1]) > 6) { moved = true; if (follow) { follow = false; card(); } } }, true); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => { press = null; }, true);
  map.on('click', e => { if (moved) return;if(window.pickingAntenna){window.skyPickDone(e.lngLat);return;} const p = e.point, crowd = map.queryRenderedFeatures(p, { layers: ['g'] })[0]; if (crowd) return map.easeTo({ center: crowd.geometry.coordinates, zoom: map.getZoom() + 1.6 }); const h = map.queryRenderedFeatures([[p.x - 12, p.y - 12], [p.x + 12, p.y + 12]], { layers: ['a', 'adot', 's', 'sdot', 'm'] }); const far = f => { const q = map.project(f.geometry.coordinates); return Math.hypot(q.x - p.x, q.y - p.y); }, near = l => l.sort((a, b) => far(a) - far(b))[0];   // the closest one, aircraft before ships
    pick((near(h.filter(f => f.layer.id[0] === 'a')) || near(h) || map.queryRenderedFeatures(p, { layers: ['aname', 'sname', 'mname'] })[0] || map.queryRenderedFeatures([[p.x - 8, p.y - 8], [p.x + 8, p.y + 8]], { layers: ['p'] })[0])?.properties.id || null); });
  for (const l of ['a', 'adot', 's', 'sdot', 'g', 'm', 'aname', 'sname', 'mname']) { map.on('mouseenter', l, () => map.getCanvas().style.cursor = 'pointer'); map.on('mouseleave', l, () => map.getCanvas().style.cursor = ''); }
  const level = () => { $('zoom').textContent = 'Zoom ' + map.getZoom().toFixed(1); }; map.on('zoom', level); level();
  map.on('zoom', () => { if (Math.abs(map.getZoom() - drawnAt) > .4) { readEdge(); drawSea(true); drawAir(true); } });   // also while zooming, or icons would close up on each other until the map rests
  map.on('moveend', () => { readEdge(); tellBox(); draw(); drawPosts(); grid(); tick(); list(); }); pull(); pullMlat(); pullPosts(); askKind(); listen(); setInterval(() => { drawAir(); const x = follow && find(chosen); if (x && !press && !map.isMoving()) map.easeTo({ center: place(x), offset: freeStrip(), duration: 600, easing: t => t }); }, 1000); map.on('dragstart', () => { if (follow) { follow = false; card(); } }); hover(); let beat = 0; setInterval(() => { if (++beat % 4 === 0 || map.getZoom() >= 13) drawSea(); }, 1000); setTimeout(drawSea, 1500); setInterval(() => { tick(); if (chosen) card(); }, 1000); setInterval(list, 4000); (function blink() { if (marksShown.length && SET.lights) shine(); setTimeout(blink, cost > 40 ? 2000 : 250); })();
});
/* ---- settings ---- */
function apply(key) {                         // one changed setting, or all of them at the start
  if (!key || ['w', 'join', 'cut', 'tint', 'region'].includes(key)) restyle();
  if (map.getLayer('a')) {
    const k = SET.size / 100; if (!key || key === 'ground') useGround(map, style.layers, SET.ground === 'detail');
    map.setLayoutProperty('a', 'icon-size', sizeRule(airBase)); map.setLayoutProperty('s', 'icon-size', sizeRule(base));
    for (const l of ['m', 'lit']) map.setLayoutProperty(l, 'icon-size', ['interpolate', ['linear'], ['zoom'], ...MARK.flatMap(([z, s]) => [z, ['*', ['get', 'z'], s * k]])]);
    for (const l of ['aname', 'sname', 'mname']) map.setLayoutProperty(l, 'visibility', SET.labels ? 'visible' : 'none'); grid();
  }
  draw(); card();
}
const save = (blob, name) => { const a = el('a', { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
const acts = {
  pause: () => { held = held ? 0 : Date.now(); panel(); tick(); },
  picture: () => { map.redraw(); const m = map.getCanvas(), c = Object.assign(document.createElement('canvas'), { width: m.width, height: m.height }), g = c.getContext('2d'), k = m.width / m.clientWidth; g.drawImage(m, 0, 0); g.font = 12 * k + 'px sans-serif'; g.textAlign = 'right'; g.fillStyle = INK; g.fillText('OpenFreeMap © OpenMapTiles, data © OpenStreetMap contributors', c.width - 8 * k, c.height - 8 * k); c.toBlob(b => save(b, 'hpradar.png')); },
  data: () => save(new Blob([JSON.stringify({ type: 'FeatureCollection', features: [...(on.air ? air : []), ...(on.mlat ? mlat : []), ...seaShown].filter(inside).map(x => point([x.lon, x.lat], { source: x.kind === 'sea' ? 'ais' : x.mlat ? 'mlat' : 'adsb', id: x.hex || x.mmsi, name: x.name, type: x.type || x.shiptype, altitude_ft: x.alt, speed_kn: x.speed, track: x.course, heading: x.hdg })) })], { type: 'application/geo+json' }), 'hpradar.geojson'),
};
const panel = () => settings($('set'), face === 'pro', !!held, apply, acts, t().close, () => $('gear').click());
$('gear').onclick = () => { const s = $('set'); s.hidden = !s.hidden; $('gear').ariaPressed = !s.hidden; list(); };
window.hpr = { drawAir, drawSea, card, list, isHeli, spots: () => spots, facts, hulls: () => hulls, planes: () => airShown, hidden: () => [moreAir, moreSea], alsoHere, lights: () => lights, find, vessel, follow: () => follow, cost: () => cost, map, pick, all, sea, SET, apply, posts: () => posts, postShown: () => postShown, seaShown: () => seaShown, marks: () => marksShown, crowds: () => crowds, made, src: async id => { const k = ['tr', 'v', 'gh', 'g', 'a'].includes(id); return (await map.getSource(k ? 'a' : id).getData()).features.filter(f => !k || f.properties.k === id); }, lines: () => lines }; words();
