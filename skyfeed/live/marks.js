// Buoys, beacons and lighthouses seen from the water. A look is one short word: body.base.bands.direction.topmark.lamp, for example pillar.float.KY.h.n.W
// Shapes and colours follow /srv/dev/lh (IALA R1001); lighthouses take their real colours from the List of Lights text.
import { n, P, round, disc } from './planes.js';
const C = { R: '#d8392e', G: '#22935a', Y: '#f0bf1d', K: '#1b1c20', W: '#fbfaf5', B: '#2f6fd0', S: '#a9b4bc', O: '#ef7d1a', T: '#a57b52' }, INK = '#17324a', SHADE = '#0b1a2a';
export const LAMP = { W: '#ffd23f', R: '#ff3b30', G: '#19c06a', Y: '#ffb300', B: '#3f8cff', V: '#a050f0' };
const K = `stroke="${INK}" stroke-width="2.200" stroke-linejoin="round"`, k = `stroke="${INK}" stroke-width="1.300" stroke-linejoin="round"`;
/* body: outline from top to foot; where the lamp stands */
const BODY = {
  tower: [-68, 0, (t, f) => `M-6.500 ${t}H6.500L11.500 ${f}H-11.500Z`], short: [-46, 0, (t, f) => `M-7 ${t}H7L11 ${f}H-11Z`], post: [-54, 0, (t, f) => `M-3.200 ${t}H3.200V${f}H-3.200Z`], pillar: [-44, -7, (t, f) => `M-5.500 ${t}H5.500L10 ${f}H-10Z`],
  can: [-36, -4, (t, f) => `M-12 ${t}H12V${f}H-12Z`], cone: [-44, -4, (t, f) => `M0 ${t}L14.500 ${f}H-14.500Z`], ball: [-34, -4, () => disc(0, -19, 15)], spar: [-52, -4, (t, f) => `M-3.600 ${t}H3.600V${f}H-3.600Z`], lattice: [-60, 0, (t, f) => `M-5 ${t}H5L13 ${f}H-13Z`], house: [-26, 0, (t, f) => `M-15 ${t}H15V${f}H-15Z`], big: [-20, -4, (t, f) => `M-22 ${t}H22L18 ${f}H-18Z`],
};
const up = (y, c, s = 1) => P(`M0 ${n(y - 12 * s)}L${7.5 * s} ${y}H${-7.5 * s}Z`, C[c], k), down = (y, c, s = 1) => P(`M${-7.5 * s} ${n(y - 12 * s)}H${7.5 * s}L0 ${y}Z`, C[c], k), ball = (y, c) => P(disc(0, y - 6, 6), C[c], k);
const TOP = { n: y => up(y, 'K') + up(y - 13, 'K'), s: y => down(y, 'K') + down(y - 13, 'K'), e: y => down(y, 'K') + up(y - 13, 'K'), w: y => up(y, 'K') + down(y - 13, 'K'), i: y => ball(y, 'K') + ball(y - 13, 'K'), o: y => ball(y, 'R'),
  can: (y, c) => P(round(0, y - 12, 12, 12, 1.5), C[c], k), cone: (y, c) => up(y, c, 1.1), x: y => P(`M-6 ${y - 12}L6 ${y}M6 ${y - 12}L-6 ${y}`, 'none', `stroke="${INK}" stroke-width="6" stroke-linecap="round"`) + P(`M-6 ${y - 12}L6 ${y}M6 ${y - 12}L-6 ${y}`, 'none', `stroke="${C.Y}" stroke-width="3.400" stroke-linecap="round"`), plus: y => P(`M0 ${y - 15}V${y}M-7.500 ${y - 8}H7.500`, 'none', `stroke="${INK}" stroke-width="6" stroke-linecap="round"`) + P(`M0 ${y - 15}V${y}M-7.500 ${y - 8}H7.500`, 'none', `stroke="${C.Y}" stroke-width="3.400" stroke-linecap="round"`),
  day: (y, c) => P(`M0 ${y - 17}L9 ${y - 8}L0 ${y + 1}L-9 ${y - 8}Z`, C[c], k), radio: y => P(`M-9 ${y - 12}Q-13 ${y - 6} -9 ${y}M9 ${y - 12}Q13 ${y - 6} 9 ${y}`, 'none', `stroke="${INK}" stroke-width="2" stroke-linecap="round"`) + P(disc(0, y - 6, 3.4), C.R, k) };
const TOPH = { n: 26, s: 26, e: 26, w: 26, i: 26 };
/* where the light shines from: above the topmark on a buoy, in the lantern on a tower */
export function lampAt(look) { const [body, , , , top] = look.split('.'), t = BODY[body][0]; return body === 'tower' || body === 'short' ? t - 7 : body === 'house' ? t - 13 : body === 'virtual' ? 0 : t - (top ? 4 + (TOPH[top] || 14) : 0) - 4; }
export function markSvg(look) {
  const [body, base, bands, dir, top, lamp] = look.split('.'), [t, f, d] = BODY[body], id = 'c' + look.replace(/\W/g, ''), shape = d(t, f), roof = (body === 'tower' || body === 'short'); let s = '';
  if (base === 'virtual') return svg(P(disc(0, -30, 24), '#ffffff', `fill-opacity=".55" stroke="#a3195b" stroke-width="2.600" stroke-dasharray="6 4.500"`) + P('M0-46L13-30L0-14L-13-30Z', C[bands[0]], `stroke="#a3195b" stroke-width="2.400"`) + P('M0-37V-23M-7-30H7', 'none', `stroke="#a3195b" stroke-width="2.200" stroke-linecap="round"`));
  if (base === 'float') s += P('M-27 1.500Q0-5 27 1.500Q0 9 -27 1.500Z', '#ffffff', 'fill-opacity=".7"') + P('M-20-7H20L16 2Q0 6 -16 2Z', C[body === 'big' ? 'Y' : bands[bands.length - 1]], K);
  else if (base === 'pile') s += P('M-9-8L-12 5M9-8L12 5M0-8V6', 'none', `stroke="${INK}" stroke-width="3" stroke-linecap="round"`) + P(round(0, -9, 28, 4.5, 1), C.S, k);
  else s += P('M-24 3Q-21-6 -11-4Q-4-9 4-5Q15-8 19-2Q24-1 25 3Z', '#9aa59b', K) + P('M-15 1Q-9-3 -3 1M6 0Q12-3 17 1', 'none', `stroke="${SHADE}" stroke-opacity=".35" stroke-width="1.200"`);
  const h = f - t, W = { ball: 30, can: 24, cone: 29, pillar: 18, post: 6.4, spar: 7.2, big: 42, house: 30 }[body] || 20; s += `<clipPath id="${id}"><path d="${shape}"/></clipPath><g clip-path="url(#${id})">`;
  [...bands].forEach((c, i) => { s += dir === 'v' ? P(`M${n(-W / 2 + i * W / bands.length)} ${t - 2}h${n(W / bands.length + .2)}V${f + 2}h${n(-W / bands.length - .2)}Z`, C[c]) : P(`M-26 ${n(t + i * h / bands.length)}H26v${n(h / bands.length + .3)}H-26Z`, C[c]); });
  s += P(`M-26 ${t - 2}h${body === 'ball' || body === 'big' ? 16 : 22}V${f + 2}h-22Z`, '#ffffff', 'fill-opacity=".3"') + P(`M${body === 'ball' ? 6 : body === 'big' ? 10 : body === 'post' || body === 'spar' ? 1 : 4} ${t - 2}H26V${f + 2}H4Z`, SHADE, 'fill-opacity=".22"');
  if (body === 'lattice') s += P(`M-26 ${t}H26V${f}H-26Z`, '#eef4f7', 'fill-opacity=".55"') + P([0, 1, 2, 3].map(i => { const y = t + i * h / 4, z = y + h / 4, a = 5 + i * 2, b = a + 2; return `M${-a} ${y}L${b} ${z}M${a} ${y}L${-b} ${z}M${-b} ${z}H${b}`; }).join(''), 'none', `stroke="${C[bands[0]] === C.W ? '#5d7385' : C[bands[0]]}" stroke-width="2.200"`);
  s += '</g>' + P(shape, 'none', K);
  if (body === 'house') s += P(`M-18 ${t}L0 ${t - 10}L18 ${t}Z`, C.R, K) + P(`M-3 ${f}v-10h6v10zM-11 ${t + 6}h5v5h-5zM6 ${t + 6}h5v5h-5z`, INK);
  if (body === 'tower') s += P(`M-1.700 -7V-13a1.700 1.700 0 0 1 3.400 0V-7ZM-1.300 -30h2.600v4.500h-2.600ZM-1.300 -48h2.600v4.500h-2.600Z`, INK);
  if (roof) s += P(round(0, t - 2.4, 19, 3.4, 1), C.S, k) + P(round(0, t - 12, 11, 10, 1), '#dff1f8', k) + P(disc(0, t - 7, 3), LAMP[lamp] || '#8fa3b0', `stroke="${INK}" stroke-width=".800"`) + P(`M-7.500 ${t - 12}L0 ${t - 19}L7.500 ${t - 12}Z`, bands[0] === 'R' ? C.R : INK, k);
  else { let y = t; if (top) { s += P(`M0 ${t}V${t - 5}`, 'none', `stroke="${INK}" stroke-width="2.200"`) + (TOP[top]?.(t - 4, bands[0]) || ''); y = t - 4 - (TOPH[top] || 14); } if (body === 'house') y = t - 9; if (lamp) s += P(round(0, y - 7.4, 6, 6.6, 2), LAMP[lamp] || LAMP.W, k); }
  return svg(s);
}
const svg = s => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-40 -102 80 116" width="80" height="116">${s}</svg>`;
export function glowSvg(colour, y) { return svg(`<defs><radialGradient id="g"><stop offset="0" stop-color="#fff"/><stop offset=".18" stop-color="${colour}"/><stop offset=".45" stop-color="${colour}" stop-opacity=".5"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></radialGradient></defs><circle cy="${y}" r="26" fill="url(#g)"/>`); }

/* AIS message 21: the kind of mark, and how such a mark usually flashes (AIS does not send the light itself) */
const AIS = { 2: 'racon', 3: 'pile', 4: 'wreck', 5: 'light', 6: 'light', 7: 'front', 8: 'front', 9: 'north', 10: 'east', 11: 'south', 12: 'west', 13: 'port', 14: 'starboard', 15: 'portpref', 16: 'starpref', 17: 'danger', 18: 'safe', 19: 'special', 31: 'lanby' };
const KIND = {   // look, usual light, name, what it tells
  north: ['pillar.float.KY.h.n.W', 'Q W', 'North cardinal mark', 'Pass to the north of it.'], east: ['pillar.float.KYK.h.e.W', 'Q(3) W 10s', 'East cardinal mark', 'Pass to the east of it.'], south: ['pillar.float.YK.h.s.W', 'Q(6)+LFl W 15s', 'South cardinal mark', 'Pass to the south of it.'], west: ['pillar.float.YKY.h.w.W', 'Q(9) W 15s', 'West cardinal mark', 'Pass to the west of it.'],
  port: ['can.float.R.h.can.R', 'Fl R 4s', 'Port hand mark', 'Coming in from sea, keep it on your left.'], starboard: ['cone.float.G.h.cone.G', 'Fl G 4s', 'Starboard hand mark', 'Coming in from sea, keep it on your right.'], portpref: ['can.float.RGR.h.can.R', 'Fl(2+1) R 12s', 'Preferred channel mark', 'The channel divides here.'], starpref: ['cone.float.GRG.h.cone.G', 'Fl(2+1) G 12s', 'Preferred channel mark', 'The channel divides here.'],
  danger: ['pillar.float.KRK.h.i.W', 'Fl(2) W 5s', 'Isolated danger mark', 'Danger right here, open water around it.'], safe: ['ball.float.RWRWR.v.o.W', 'Iso W 4s', 'Safe water mark', 'Safe water on every side.'], special: ['pillar.float.Y.h.x.Y', 'Fl Y 5s', 'Special mark', 'Marks a special area, a cable or a pipe. See the chart.'], wreck: ['pillar.float.BYBYB.v.plus.B', 'Al BY 3s', 'New wreck mark', 'A new wreck lies here, keep well clear.'],
  light: ['short.rock.W.h..W', 'Fl W 5s', 'Light', 'A fixed light on the shore or on a rock.'], front: ['post.rock.W.h.day.W', 'Iso W 4s', 'Leading light', 'Two of these in one line show the way in.'], racon: ['pillar.float.Y.h.radio.', '', 'Radar beacon', 'Answers a ship radar with a letter in Morse.'], pile: ['lattice.pile.S.h..Y', 'Fl Y 5s', 'Fixed structure at sea', 'A platform, a turbine or another structure.'], lanby: ['big.float.YRY.h..W', 'Fl W 5s', 'Large buoy', 'A large navigation buoy or a light vessel.'],
  point: ['post.pile.S.h.day.', '', 'Reference point', 'The station did not say which kind of mark it is.'], virtual: ['post.virtual.Y.h..', '', 'Virtual mark', 'Exists only on the screen. There is nothing in the water.'],
};
const SWAP = { R: 'G', G: 'R' }, swap = s => s.replace(/[RG]/g, c => SWAP[c]);
export function aisMark(m, region = 'A') {
  const virtual = String(m.mmsi)[5] === '6', floats = m.code >= 20 && m.code <= 30, key = virtual ? 'virtual' : AIS[floats ? m.code - 11 : m.code] || 'point', [look, light, name, tells] = KIND[key]; let l = look, r = light;
  if (region === 'B' && /port|star/.test(key)) { const p = l.split('.'); p[2] = swap(p[2]); p[5] = swap(p[5]); l = p.join('.'); r = r.replace(/ ([RG])/, (_, c) => ' ' + SWAP[c]); }
  if (!floats && m.code >= 9 && m.code <= 19) l = l.replace('.float.', '.pile.');   // codes 9 to 19 stand on the bottom, 20 to 30 float
  return { look: l, light: r, name, tells: key === 'virtual' ? tells : tells + (floats || !/^(north|east|south|west|port|star|danger|safe|special)/.test(key) ? '' : ' It stands on the sea bed.') };
}

/* the List of Lights describes each structure in words: "White cylindrical tower, red bands" */
const WORDS = { white: 'W', red: 'R', green: 'G', yellow: 'Y', black: 'K', gray: 'S', grey: 'S', blue: 'B', orange: 'O', brown: 'T', stone: 'T', brick: 'T', granite: 'S', aluminum: 'S' }, cols = '(white|red|green|yellow|black|gr[ae]y|blue|orange|brown)';
export function lookOf(text = '', light = '', range = 0) {
  const d = (text || '').toLowerCase(), lamp = /\b(W|R|G|Y|B|V)/.exec((light || '').replace(/^(LFl|Fl|F|Iso|Oc|Q|VQ|UQ|Mo\(\w+\)|Al)[^ ]*/, ''))?.[1] || (light ? 'W' : ''), iala = /^(port|starboard|isolated|safe|special|[nsew]\. cardinal)(?: \((a|b)\))?/.exec(d);
  if (iala) { const key = { port: 'port', starboard: 'starboard', isolated: 'danger', safe: 'safe', special: 'special', 'n. cardinal': 'north', 's. cardinal': 'south', 'e. cardinal': 'east', 'w. cardinal': 'west' }[iala[1]], p = KIND[key][0].split('.'); if (iala[2] === 'b') p[2] = swap(p[2]); p[5] = lamp; p[1] = /buoy(?!ant)/.test(d) ? 'float' : 'pile'; return p.join('.'); }
  const first = WORDS[new RegExp('\\b' + cols + '\\b').exec(d)?.[1]] || WORDS[/stone|brick|granite|aluminum/.exec(d)?.[0]] || (/framework|skeleton|metal|lattice/.test(d) ? 'S' : 'W'), all = [...d.matchAll(new RegExp('\\b' + cols + '\\b', 'g'))].map(m => WORDS[m[1]]), two = all.find(c => c !== first);
  let bands = first; if (two && /band|stripe|checkered/.test(d)) bands = /\bband\b/.test(d) ? first + two + first : first + two + first + two + first; else if (two && new RegExp(cols + ' (top|lantern|cupola|gallery)').test(d)) bands = two + first + first + first; else if (two && new RegExp(cols + ' base').test(d)) bands = first + first + two;
  const dir = /vertical|stripe/.test(d) && !/daymark/.test(d) ? 'v' : 'h', body = /buoy(?!ant)/.test(d) ? /super|large/.test(d) ? 'big' : 'pillar' : /framework|skeleton|lattice|tripod|pylon/.test(d) ? 'lattice' : /tower|lighthouse|pyramid|fiberglass/.test(d) || !d && range >= 10 ? range >= 14 ? 'tower' : 'short' : /building|house|hut|dwelling/.test(d) ? 'house' : /post|mast|column|pile|pole|pipe|dolphin|pedestal|lantern|beacon|daymark/.test(d) || !d ? 'post' : 'short';
  const day = body === 'post' && /daymark|triang|diamond/.test(d) ? 'day' : ''; return [body, body === 'pillar' || body === 'big' ? 'float' : /pile|dolphin|platform/.test(d) ? 'pile' : 'rock', bands.slice(0, 5), dir, day, lamp].join('.');
}

/* rhythm: is the light on at second s? flash and dark lengths come from the list when it has them */
const MORSE = { A: '.-', B: '-...', U: '..-', V: '...-', D: '-..', K: '-.-' };
export function burns(light, s, period, flash, dark) {
  if (!light) return ''; const m = /^([A-Za-z]+)(?:\(([^)]+)\))?(\+LFl)? ?([WRGYBV]*)/.exec(light), [, kind, group, long, col] = m, hue = col[0] || 'W', P0 = +/([\d.]+)s$/.exec(light)?.[1] || period || { Q: 1, VQ: .5, UQ: .25 }[kind] || (group ? 10 : 5);
  if (kind === 'F') return hue; if (kind === 'Al') return (col || 'WR')[Math.floor(s / (P0 / 2)) % Math.max(2, col.length)] || hue; if (kind === 'Iso') return s % P0 < P0 / 2 ? hue : '';
  const beats = []; if (kind === 'Mo') { let t = 0; for (const c of MORSE[group] || '.-') { const l = c === '.' ? .4 : 1.2; beats.push([t, t + l]); t += l + .4; } }
  else { const quick = kind.endsWith('Q'), f = quick ? .4 : flash || (kind === 'LFl' ? 2 : Math.min(1, P0 * .15)), sets = (group || '1').split('+').map(Number), total = sets.reduce((a, b) => a + b, 0), gap = quick && group ? 1 - f : dark && total > 1 ? dark : Math.min(1.6, (P0 - total * f) / (total + sets.length)); let t = 0; for (const c of sets) { for (let i = 0; i < c; i++) { beats.push([t, t + f]); t += f + Math.max(.2, gap); } t += Math.max(.3, gap); } if (long) beats.push([t, t + 2]); }
  const at = s % Math.max(P0, .5), on = beats.some(([a, b]) => at >= a && at < b); return (kind === 'Oc' ? !on : on) ? hue : '';
}
const HOW = { F: 'steady', Fl: 'flashing', LFl: 'long flash', Iso: 'equal light and dark', Oc: 'mostly on, short dark', Q: 'quick flashing', VQ: 'very quick flashing', Mo: 'Morse', Al: 'changing colour' }, HUE = { W: 'White', R: 'Red', G: 'Green', Y: 'Yellow', B: 'Blue', V: 'Violet' };
export function saying(light, period) {
  const m = /^([A-Za-z]+)(?:\(([^)]+)\))?(\+LFl)? ?([WRGYBV]*)/.exec(light || ''); if (!m) return ''; const p = /([\d.]+)s$/.exec(light)?.[1] || period, g = m[2] && m[1] !== 'Mo' ? m[2].split('+').reduce((a, b) => a + +b, 0) : 0;
  return `${[...m[4]].map(c => HUE[c]).join(' and ') || 'White'}, ${g > 1 ? `${g} ${m[1] === 'Oc' ? 'dark breaks' : 'flashes'}${m[3] ? ' and a long one' : ''}` : m[1] === 'Mo' ? `Morse letter ${m[2]}` : HOW[m[1]] || m[1]}${p ? ` every ${p} s` : ''}`;
}
export const EXAMPLES = [...Object.values(KIND).map(([l, , t]) => [l, t]), ['tower.rock.W.h..W', 'White tower'], ['tower.rock.WRWRW.h..W', 'Red bands'], [lookOf('White round concrete tower, black bands', 'Fl W', 20), 'Black bands'], [lookOf('White cylindrical tower, red top', 'Fl R', 9), 'Red top'], [lookOf('Red round concrete tower', 'Fl R', 9), 'Red tower'], [lookOf('Green post', 'Fl G', 3), 'Green post'], [lookOf('White metal framework tower', 'Fl W', 9), 'Framework'], [lookOf('White hut', 'Fl W', 5), 'Hut'], [lookOf('Blue and gray octagonal tower, white and yellow building', 'Fl(2) W 15s', 22), 'Hon Dau']];
