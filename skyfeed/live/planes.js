// Aircraft drawn for this map, seen from above, nose up, in a box of 72 units around 0. One line of numbers per type, one hand for all of them.
export const n = v => +v.toFixed(2), P = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
export const mix = (hex, to, k) => { const a = rgb(hex), b = rgb(to); return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',')})`; };
function rgb(c) {
  let m = /^#(..)(..)(..)$/.exec(c); if (m) return m.slice(1).map(h => parseInt(h, 16));
  m = /^hsl\(([\d.]+), ?([\d.]+)%, ?([\d.]+)%\)$/.exec(c); if (!m) return c.match(/\d+/g).slice(0, 3).map(Number);
  const [h, s, l] = [+m[1], m[2] / 100, m[3] / 100], a = s * Math.min(l, 1 - l), f = k => { const q = (k + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(q - 3, 9 - q, 1)))); }; return [f(0), f(8), f(4)];
}
/* wing: y where the front edge meets the body, c chord there, s half span, b how far the tip lies back, t chord at the tip, k [x, y] corner in the rear edge */
export const both = f => f(1) + f(-1);
const edge = (w, x) => w.y + w.b * x / w.s, rear = (w, x) => { const p = w.k ? [[0, w.y + w.c], w.k, [w.s, w.y + w.b + w.t]] : [[0, w.y + w.c], [w.s, w.y + w.b + w.t]]; let i = 0; while (i < p.length - 2 && x > p[i + 1][0]) i++; const [a, b] = [p[i], p[i + 1]]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); };
const wing = w => { const a = `${n(w.s - 1.6)} ${n(edge(w, w.s - 1.6))}`, t = n(w.y + w.b), e = n(w.y + w.b + w.t), K = w.k; return `M0 ${n(w.y)}L${a}Q${w.s} ${t} ${w.s} ${n(t + 1.4)}V${e}${K ? `L${K[0]} ${K[1]}` : ''}L0 ${n(w.y + w.c)}${K ? `L${-K[0]} ${K[1]}` : ''}L${-w.s} ${e}V${n(t + 1.4)}Q${-w.s} ${t} -${a}Z`; };
const flap = (w, a, z) => both(m => { const q = x => rear(w, x) - (rear(w, x) - edge(w, x)) * .3, mid = w.k && w.k[0] > a && w.k[0] < z ? w.k[0] : null; return `M${n(m * a)} ${n(q(a))}${mid ? `L${m * mid} ${n(q(mid))}` : ''}L${n(m * z)} ${n(q(z))}V${n(rear(w, z))}${mid ? `L${m * mid} ${n(rear(w, mid))}` : ''}L${n(m * a)} ${n(rear(w, a))}Z`; });
const hull = (b, sharp = 1) => { const [f, r, w] = b, h = w / 2; return `M0 ${f}C${n(h * .75 / sharp)} ${n(f + .3)} ${h} ${n(f + w * .75)} ${h} ${n(f + w * 1.5 * sharp)}V${n(r - w * 2.1)}C${h} ${n(r - w)} ${n(h * .4)} ${n(r - 1)} 0 ${r}C${n(-h * .4)} ${n(r - 1)} ${-h} ${n(r - w)} ${-h} ${n(r - w * 2.1)}V${n(f + w * 1.5 * sharp)}C${-h} ${n(f + w * .75)} ${n(-h * .75 / sharp)} ${n(f + .3)} 0 ${f}Z`; };
export const round = (x, y, w, h, r) => `M${n(x - w / 2 + r)} ${n(y)}h${n(w - 2 * r)}q${r} 0 ${r} ${r}v${n(h - 2 * r)}q0 ${r} ${-r} ${r}h${n(2 * r - w)}q${-r} 0 ${-r} ${-r}v${n(2 * r - h)}q0 ${-r} ${r} ${-r}z`;
export const disc = (x, y, r) => `M${n(x - r)} ${n(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
/* b body [nose, tail, width], w wing, h tailplane, T tailplane on top of the fin, j jets under the wing [x, width, length], r jets at the rear [x, y, width, length], p propellers [x, blade], z drawn size, dark body in the wing colour */
const jet = (y, c, s, b, t, k) => ({ y, c, s, b, t, k }), LIST = {
  a320: { b: [-31, 31, 8], w: jet(-9, 15, 31, 16, 4, [11, 6]), h: jet(21, 7, 12, 6, 3), j: [[11, 5.4, 10]] },
  b738: { b: [-32, 31, 7.6], w: jet(-9, 16, 30, 17, 3.4, [10, 6]), h: jet(20, 8, 13, 7, 3), j: [[10, 6, 9]], tip: 1 },
  a220: { b: [-29, 29, 7.4], w: jet(-7, 13, 31, 14, 3.4, [10, 6]), h: jet(20, 7, 11.5, 6, 3), j: [[10, 6.4, 10]], z: .98 },
  a330: { b: [-33, 33, 8.6], w: jet(-10, 17, 34, 21, 3.6, [12, 7]), h: jet(23, 8, 13, 7, 3), j: [[12, 6.4, 11]], z: 1.1, tip: 1 },
  b777: { b: [-35, 34, 8.8], w: jet(-10, 18, 34, 20, 2.4, [12.5, 7.5]), h: jet(23, 9, 14, 8, 3), j: [[12, 7.6, 12]], z: 1.12 },
  b747: { b: [-34, 33, 9.4], w: jet(-13, 20, 33, 25, 3.4, [12, 8]), h: jet(22, 9, 14, 8, 3), j: [[11.5, 5.8, 10], [21.5, 5.8, 10]], hump: 1, tip: 1, z: 1.13 },
  a380: { b: [-33, 33, 11], w: jet(-13, 23, 35, 24, 4, [14, 10]), h: jet(21, 10, 16, 8, 4), j: [[12.5, 6, 10], [22.5, 6, 10]], z: 1.17 },
  g650: { b: [-31, 30, 6.6], w: jet(-3, 14, 28, 17, 3, [9, 9.5]), h: jet(25, 6, 11, 5, 3), T: 1, r: [6.2, 11, 5, 11], tip: 1, z: 1, sharp: 1.2 },
  challenger: { b: [-29, 29, 7.2], w: jet(-3, 13, 25, 14, 3, [8.5, 8.5]), h: jet(24, 6, 10.5, 5, 3), T: 1, r: [6.6, 10, 5.2, 11], tip: 1, z: .97 },
  cj3: { b: [-26, 26, 7], w: jet(-1, 9.5, 27, 4, 4), h: jet(21, 5.6, 11, 4, 3), T: 1, r: [6.2, 8, 4.8, 9.5], z: .95, sharp: 1.15 },
  atr72: { b: [-30, 30, 7.4], w: jet(-6, 8, 33, 2.4, 4), h: jet(25, 5.6, 11.5, 3, 3.4), T: 1, p: [[11.5, 7]], z: .98 },
  dash8: { b: [-32, 30, 7], w: jet(-5, 7.6, 32, 2, 4), h: jet(25, 5.6, 11.5, 2.4, 3.6), T: 1, p: [[11.5, 7.4]], z: .98 },
  kingair: { b: [-26, 25, 7.4], w: jet(-6, 9.5, 29, 3.4, 4), h: jet(20, 5.6, 11.5, 3.6, 3), T: 1, p: [[9.5, 5.6]], z: .95 },
  tbm: { b: [-24, 25, 7], w: jet(-6, 9, 28, 2.4, 4.4), h: jet(19, 5.6, 11, 2.4, 3.4), front: 7.4, z: .95 },
  sr22: { b: [-20, 23, 7.4], w: jet(-7, 8.4, 27, 1.6, 4.6), h: jet(17.5, 5, 10, 1.6, 3.4), front: 7, canopy: 1, z: .95 },
  c172: { b: [-20, 23, 7.4], w: jet(-9, 9, 27, .8, 6.6), h: jet(17, 5.6, 10, 1.4, 3.6), front: 7, high: 1, z: .95 },
  biplane: { b: [-19, 21, 7.4], w: jet(-10, 8.6, 24, .4, 7.8), h: jet(15.5, 5.6, 9.5, 1.4, 3.6), front: 7.4, high: 1, canopy: 1, z: .95 },
  c130: { b: [-29, 30, 9.6], w: jet(-9, 10.4, 34, 2, 5), h: jet(22.5, 7.4, 14, 2.4, 4.4), p: [[10, 6], [20.5, 6]], z: 1.05, high: 1 },
  c17: { b: [-32, 32, 11.4], w: jet(-11, 17, 33, 17, 5, [12, 6.5]), h: jet(26, 7, 15, 6, 4), T: 1, j: [[11.5, 5.8, 11], [21, 5.8, 11]], z: 1.14, high: 1, tip: 1 },
  b52: { b: [-33, 32, 7.2], w: jet(-15, 15, 35, 25, 4, [10, 2]), h: jet(21, 8, 14, 8, 3), j: [[12, 6.6, 9], [21.5, 6.6, 9]], z: 1.16, dark: 1 },
  f16: { b: [-31, 27, 6.6], w: jet(-7, 22, 19, 17, 4), h: jet(17, 9, 11.5, 7, 3.4), z: .95, dark: 1, canopy: 1, sharp: 1.7, burn: 1 },
  f35: { b: [-28, 25, 9], w: jet(-8, 23, 20, 14, 6), h: jet(16, 9, 13, 7, 4), z: .96, dark: 1, canopy: 1, sharp: 1.5, burn: 1, fins: 1 },
  glider: { b: [-17, 23, 5.4], w: jet(-6, 5.6, 35, 2, 2.4), h: jet(19, 4, 8, 1.4, 2.4), T: 1, canopy: 1, z: 1 },
};
export const GLASS = '#17324a';
/* Gloss: the same few see-through gradients over every colour. Light falls on the middle of a round body, so it stays right however the icon is turned. Two copies in one page are identical, so sharing the names does no harm. */
const stop = (o, c, a) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`, D = '#0b1a2a', L = '#ffffff';
const SHINE = `<defs><linearGradient id="hpr-tube">${stop(0, D, .5) + stop(.2, D, .12) + stop(.34, L, .12) + stop(.45, L, .6) + stop(.55, L, .6) + stop(.66, L, .12) + stop(.8, D, .12) + stop(1, D, .5)}</linearGradient><linearGradient id="hpr-sheet" x2="0" y2="1">${stop(0, L, .5) + stop(.3, L, .1) + stop(.6, D, .03) + stop(1, D, .14)}</linearGradient><linearGradient id="hpr-root">${stop(0, L, .12) + stop(.3, L, 0) + stop(.44, D, .32) + stop(.56, D, .32) + stop(.7, L, 0) + stop(1, L, .12)}</linearGradient></defs>`;
const SILVER = '#e4e9ee', FAT = 1.1;         // painted bodies are drawn a little wider than real ones, or the colours vanish at map size
function plane(o, c) {
  const { col, line, w: sw, fill, look: v, shine } = c, k = `stroke="${line}" stroke-width="${sw}"`, thin = `stroke="${line}" stroke-width="${n(sw * .6)}"`, glow = (d, g) => shine ? P(d, `url(#hpr-${g})`) : ''; let s = '';
  const wings = v ? SILVER : col, eng = v ? v.eng : c.body, body = o.dark ? mix(v?.main || col, '#ffffff', .22) : c.body, [f, r, w0] = o.b, w = n(v && !o.dark ? w0 * FAT : w0), h = n(w / 2), B = [f, r, w];
  const engine = (x, y, w, l, q) => { const d = round(x, y, w, l, q); return P(d, fill(eng), k) + glow(d, 'tube') + P(round(x, y + .8, w * .66, 2, .9), fill(GLASS)); };
  const jets = () => (o.j || []).map(([x, w, l]) => both(m => engine(m * x, edge(o.w, x) - l * .55, w, l, w * .4))).join('');
  const props = () => (o.p || []).map(([x, r]) => both(m => { const y = edge(o.w, x), d = round(m * x, y - 7, 4.6, rear(o.w, x) - y + 9, 2); return P(disc(m * x, y - 6.6, r), fill(GLASS), 'fill-opacity=".16"') + P(d, fill(eng), k) + glow(d, 'tube') + P(round(m * x, y - 7.6, 2 * r, 1.9, .9), GLASS); })).join('');
  const surface = (w, a, z, col, tip) => {    // a wing or tailplane: colour, painted tip, gloss, flap
    const d = wing(w), t = w.s * (w.s > 17 ? .72 : .3), id = `hpr-${c.key}-${n(w.s)}`, dk = mix(col, D, .3); let q = P(d, fill(col));
    if (tip) q += `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${P(both(m => `M${n(m * t)}-60L${n(m * 60)}-60V60H${n(m * (t - 2.4))}Z`), fill(tip))}</g>`;
    q += glow(d, 'sheet') + glow(d, 'root') + P(flap(w, a, tip ? t - 1 : z), fill(dk), shine ? 'fill-opacity=".5"' : '');
    if (w.s > 17) q += P(both(m => `M${n(m * 4)} ${n(edge(w, 4) + 1.5)}L${n(m * (w.s - 3))} ${n(edge(w, w.s - 3) + 1.3)}`), 'none', `stroke="${fill(mix(col, L, shine ? .8 : .3))}" stroke-width="1.2" stroke-linecap="round"`);
    return q + P(d, 'none', k);
  };
  const tips = o.tip ? P(both(m => `M${n(m * (o.w.s - 1.2))} ${n(o.w.y + o.w.b - .4)}L${n(m * (o.w.s + .6))} ${n(o.w.y + o.w.b + o.w.t + 1.8)}L${n(m * (o.w.s - 1.6))} ${n(o.w.y + o.w.b + o.w.t)}Z`), fill(v ? v.tips : mix(col, D, .34)), thin) : '';
  const skin = hull(B, o.sharp); let coat = '';
  if (v && !o.dark) {                         // the airline's paint, cut to the body
    const id = `hpr-${c.key}-body`, at = f + (r - f) * v.rear, vee = (y, c) => P(`M${-h - 1} ${n(y - w * .45)}Q0 ${n(y + w * .75)} ${h + 1} ${n(y - w * .45)}V60H${-h - 1}Z`, fill(c)), step = w * .3;
    if (v.rear < 1) { [...v.bands].reverse().forEach((b, i) => { coat += vee(at - step * (v.bands.length - i), b); }); coat += vee(at, v.tail); if (v.end) coat += vee(r - w * .75, v.end); }
    (v.stripe || []).forEach((q, i) => { coat += P(both(m => `M${n(m * h * (.8 - i * .24))} ${n(f + w * 1.5)}V${n(r - w * .9)}`), 'none', `stroke="${fill(q)}" stroke-width="${n(w * .13)}"`); });
    coat = `<clipPath id="${id}"><path d="${skin}"/></clipPath><g clip-path="url(#${id})">${coat}</g>`;
  }
  const trunk = P(skin, fill(body)) + coat + glow(skin, 'tube') + P(skin, 'none', k) + P(both(m => `M${n(m * w * .36)} ${n(f + w * 1.7)}V${n(r - w * 1.9)}`), 'none', `stroke="${fill(o.dark ? mix(body, D, .3) : GLASS)}" stroke-opacity="${o.dark ? .5 : .55}" stroke-width="${n(w * .09)}" ${o.dark ? '' : 'stroke-dasharray=".9 1"'}`);
  const eye = o.canopy ? P(`M0 ${n(f + w * 1.1)}C${n(w * .34)} ${n(f + w * 1.3)} ${n(w * .34)} ${n(f + w * 2.2)} 0 ${n(f + w * 2.6)}C${n(-w * .34)} ${n(f + w * 2.2)} ${n(-w * .34)} ${n(f + w * 1.3)} 0 ${n(f + w * 1.1)}Z`, fill(GLASS)) + (shine ? P(`M0 ${n(f + w * 1.3)}Q${n(w * .12)} ${n(f + w * 1.7)} 0 ${n(f + w * 2.1)}Q${n(-w * .12)} ${n(f + w * 1.7)} 0 ${n(f + w * 1.3)}Z`, '#ffffff', 'fill-opacity=".7"') : '') : P(`M${n(-w * .33)} ${n(f + w * .78)}Q0 ${n(f + w * .3)} ${n(w * .33)} ${n(f + w * .78)}L${n(w * .27)} ${n(f + w * 1.05)}Q0 ${n(f + w * .74)} ${n(-w * .27)} ${n(f + w * 1.05)}Z`, fill(GLASS));
  const tail = surface(o.h, w * .3, o.h.s - 1.4, v ? SILVER : col, v && !o.dark && v.plane), y1 = r - w * 1.75, fw = v ? .24 : .15;
  const fin = o.fins ? P(both(m => `M${m * 5} 9L${m * 8} 18L${m * 5.4} 18Z`), fill(mix(col, D, .34)), thin) : P(`M0 ${n(y1)}L${n(w * fw)} ${n(r - 1.6)}L0 ${n(r + 1.6)}L${n(-w * fw)} ${n(r - 1.6)}Z`, fill(v ? v.fin : mix(col, D, .34)), thin) + (v ? P(`M0 ${n(y1 + w * .85)}L${n(w * .12)} ${n(r - 2.6)}L0 ${n(r - 1)}L${n(-w * .12)} ${n(r - 2.6)}Z`, fill(v.mark)) : '');
  if (o.burn) s += P(round(0, r - 3, w * .62, 5, 1.4), fill('#5b6b7a'), k);
  const mainwing = surface(o.w, w * .5 + .6, o.w.s * (o.dark ? .8 : .72), o.dark && v ? mix(v.main, L, .1) : wings, v && !o.dark && v.tips) + tips;
  s += o.T ? '' : tail; s += jets(); if (!o.high) s += mainwing; s += o.high ? '' : props();
  if (o.r) s += both(m => engine(m * (o.r[0] + (w - w0) / 2), o.r[1], o.r[2], o.r[3], 2));
  s += trunk + (o.hump ? P(`M0 ${n(f + w * .95)}C${n(w * .3)} ${n(f + w)} ${n(w * .3)} ${n(f + w * 2.3)} 0 ${n(f + w * 2.8)}C${n(-w * .3)} ${n(f + w * 2.3)} ${n(-w * .3)} ${n(f + w)} 0 ${n(f + w * .95)}Z`, fill('#ffffff'), 'fill-opacity=".7"') : '');
  if (o.high) s += props() + mainwing; s += eye + fin + (o.T ? tail : '');
  if (o.front) s += P(disc(0, f - .2, o.front), fill(GLASS), 'fill-opacity=".14"') + P(round(0, f - 1, 2 * o.front, 2, 1), GLASS) + P(disc(0, f, 1.7), fill(v?.main || col), thin);
  return s;
}
/* True outlines (shapes.json, one unit = one metre): the same paint and gloss, cut to the real shape of the type. */
export const SHAPES = {};
export const useShapes = s => { Object.assign(SHAPES, s); for (const [a, b] of Object.entries(LIKE)) if (SHAPES[b] && !SHAPES[a]) SHAPES[a] = SHAPES[b]; };
/* types that look the same from above, or differ only in length by little */
const LIKE = { A319: 'A19N', AT72: 'AT75', AT76: 'AT75', AT73: 'AT75', AT43: 'AT45', AT46: 'AT45', AT42: 'AT45', B77F: 'B77L', BE20: 'B350', BE30: 'B350', C30J: 'C130', C5: 'C5M', C25A: 'C25B', C25C: 'C25B', C25M: 'C25B', C182: 'C172', C152: 'C172', C150: 'C172', C170: 'C172', C177: 'C172', DH8A: 'DH8C', DH8B: 'DH8C', E145: 'E35L', E135: 'E35L', E45X: 'E35L', E75L: 'E170', E75S: 'E170', E190: 'E195', E290: 'E195', E295: 'E195', F900: 'FA7X', FA8X: 'FA7X', GLF4: 'GLF6', GLF5: 'GLF6', GA5C: 'GLF6', GA6C: 'GLF6', GA7C: 'GLF6', GA8C: 'GLF6', GLEX: 'GL5T', GL6T: 'GL5T', GL7T: 'GL5T', LJ45: 'LJ35', LJ60: 'LJ35', LJ75: 'LJ35', K35R: 'K35E', P28R: 'P28A', P28B: 'P28A', P32R: 'P28A', PA32: 'P28A', RJ1H: 'RJ85', RJ70: 'RJ85', B461: 'RJ85', B462: 'RJ85', B463: 'RJ85', S22T: 'SR22', SR20: 'SR22', DA62: 'DA42', SB20: 'SF34', B37M: 'B38M', B3XM: 'B39M', B736: 'B737', B741: 'B742', B743: 'B744', F18: 'F18H', PC7: 'PC9', P46T: 'PA46', M600: 'PA46', B1: 'B1', SU27: 'F15' };
const SPIN = { AT45: 2, AT75: 2, ATP: 2.1, AN12: 2.2, AN26: 2, B190: 1.4, B350: 1.35, BN2P: 1, C130: 2.05, A400: 2.65, C160: 2.7, C208: 1.35, C172: .95, C295: 2, CN35: 1.7, C2: 2, D228: 1.35, D328: 1.8, DA42: .95, DC3: 1.75, DH8C: 2, DH8D: 2.05, DO27: 1, DO28: 1, E300: 1, F406: 1.2, F50: 1.8, J328: 0, P28A: .95, P3: 2.05, PA46: 1, PC12: 1.35, PC6T: 1.3, PC9: 1.2, SC7: 1.3, SF25: .8, SF34: 1.7, SR22: 1, ST75: 1.2, CL2T: 2, B29: 2.5, SGUP: 2.1 };
const WAR = /^(A4|A10|AJET|EUFI|F15|F16|F18.|F22|F35|VF35|F5|HAWK|HUNT|L159|M326|MIRA|MRF1|RFAL|SB39|T38|TOR|A400|C17|C5M|C130|C160|B1|B52|K35E|R135|E3.F|E8|P1|P3|U2|Q4|C2|KC2)$/;
const ONE = /^(C172|C208|DO27|E300|P28A|PA46|PC12|PC6T|PC9|SF25|SR22|ST75)$/;                     // one propeller, at the nose
export const military = t => !!SHAPES[t] && WAR.test(same(t));
const enlarge = q => 62 * Math.min(1.24, Math.max(.8, (Math.max(q.len, q.span) / 40) ** .3)) / Math.max(q.len, q.span);   // picture units for one metre: big types look big, small ones stay easy to see
const same = k => Object.keys(SHAPES).find(n => SHAPES[n] === SHAPES[k]);
function real(k, c) {
  const q = SHAPES[k], id = same(k), u = enlarge(q), { col, fill, look: v, shine, line } = c, m = x => n(x), [cx, cy] = q.at, y0 = -q.len / 2, y1 = q.len / 2, war = WAR.test(id), hw = q.h, fat = hw * 1.03, L2 = q.len, tag = `hpr-${id}${c.key.includes('-p') ? '-p' : ''}`;
  if (ART[id] && shine) { const z = L2 * u / ART[id].long * 88; return `<image href="${ART[id].body}" x="${m(-z / 2)}" y="${m(-z / 2)}" width="${m(z)}" height="${m(z)}"/>`; }
  const pen = `stroke="${line}" stroke-width="${m(c.w0 / u)}"`, fine = `stroke="${line}" stroke-width="${m(c.w0 * .4 / u)}"`, use = `transform="translate(${m(-cx)} ${m(-cy)})"`, cut = d => `<g clip-path="url(#${tag})">${d}</g>`, glow = (d, g) => shine ? P(d, `url(#hpr-${g})`) : '';
  const box = (x0, x1, a, b) => `M${m(x0)} ${m(a)}H${m(x1)}V${m(b)}H${m(x0)}Z`, base = war ? mix(v?.main || col, '#8b98a3', v ? .5 : .15) : v ? SILVER : col, all = box(-q.span / 2 - 1, q.span / 2 + 1, y0 - 1, y1 + 1);
  let s = `<clipPath id="${tag}"><path d="${q.d}" ${use}/></clipPath>`, inside = P(all, fill(base)) + glow(all, 'sheet');
  if (v && !war) { const t = q.span / 2 * .74; inside += P(both(g => `M${m(g * t)} ${m(y0)}L${m(g * q.span)} ${m(y0)}V${m(y1)}H${m(g * (t - q.span * .03))}Z`), fill(v.tips)); if (v.plane) { const top = y1 - L2 * .24; inside += P(box(-q.span * .3, -hw * 1.9, top, y1) + box(hw * 1.9, q.span * .3, top, y1), fill(v.plane)); } }
  inside += glow(all, 'root');
  /* the body: straight, then narrowing to the tail */
  const w = 2 * fat, a = y0 + L2 * (v?.rear ?? 1), skin = `M${m(-fat)} ${m(y0)}H${m(fat)}V${m(y1 - L2 * .27)}L${m(fat * .3)} ${m(y1)}H${m(-fat * .3)}L${m(-fat)} ${m(y1 - L2 * .27)}Z`, vee = (y, color) => P(`M${m(-fat)} ${m(y - w * .4)}Q0 ${m(y + w * .7)} ${m(fat)} ${m(y - w * .4)}V${m(y1 + 1)}H${m(-fat)}Z`, fill(color)); let coat = P(skin, fill(war ? mix(base, L, .18) : c.body));
  if (v && !war) { if (v.rear < 1) { [...v.bands].reverse().forEach((b, i) => { coat += vee(a - w * .3 * (v.bands.length - i), b); }); coat += vee(a, v.tail); if (v.end) coat += vee(y1 - w * .9, v.end); } (v.stripe || []).forEach((b, i) => { coat += P(both(g => `M${m(g * fat * (.8 - i * .26))} ${m(y0 + w * 1.5)}V${m(y1 - w * .9)}`), 'none', `stroke="${fill(b)}" stroke-width="${m(w * .14)}"`); }); }
  inside += `<clipPath id="${tag}-b"><path d="${skin}"/></clipPath><g clip-path="url(#${tag}-b)">${coat}${glow(box(-fat, fat, y0, y1), 'tube')}</g>` + P(skin, 'none', fine);
  for (const [x0, x1, e0, e1] of q.eng) { const d = box(x0, x1, e0 - .2, e1 + (e1 - e0) * .35); inside += P(d, fill(v ? v.eng : war ? base : c.body)) + glow(d, 'tube') + P(box(x0, x1, e0 - .2, e0 + (x1 - x0) * .22), fill(GLASS)); }
  s += cut(inside);
  if (!war && L2 > 18) s += P(both(g => `M${m(g * fat * .72)} ${m(y0 + w * 1.7)}V${m(y1 - L2 * .3)}`), 'none', `stroke="${GLASS}" stroke-opacity=".5" stroke-width="${m(w * .07)}" stroke-dasharray="${m(w * .11)} ${m(w * .13)}"`);
  for (const [d, x, y] of q.lines) s += `<path d="${d}" transform="translate(${m(x - cx)} ${m(y - cy)})" fill="none" stroke="${line}" stroke-opacity=".75" stroke-width="${m(c.w0 * .4 / u)}"/>`;
  for (const d of q.more) s += `<path d="${d}" ${use} fill="none" ${fine}/>`;
  const f = y0 + w * .42; s += WAR.test(id) && L2 < 25 ? P(`M0 ${m(y0 + L2 * .14)}C${m(hw * 1.1)} ${m(y0 + L2 * .2)} ${m(hw * 1.1)} ${m(y0 + L2 * .3)} 0 ${m(y0 + L2 * .36)}C${m(-hw * 1.1)} ${m(y0 + L2 * .3)} ${m(-hw * 1.1)} ${m(y0 + L2 * .2)} 0 ${m(y0 + L2 * .14)}Z`, fill(GLASS)) : L2 < 13 ? P(`M${m(-hw * .8)} ${m(y0 + L2 * .3)}Q0 ${m(y0 + L2 * .22)} ${m(hw * .8)} ${m(y0 + L2 * .3)}V${m(y0 + L2 * .37)}H${m(-hw * .8)}Z`, fill(GLASS)) : P(`M${m(-hw * .62)} ${m(f + hw * .55)}Q0 ${m(f - hw * .25)} ${m(hw * .62)} ${m(f + hw * .55)}L${m(hw * .5)} ${m(f + hw * .95)}Q0 ${m(f + hw * .4)} ${m(-hw * .5)} ${m(f + hw * .95)}Z`, fill(GLASS));
  const top = y1 - L2 * .2, half = w * .17; if (v && !war) s += P(`M0 ${m(top)}L${m(half)} ${m(y1 - L2 * .03)}L0 ${m(y1)}L${m(-half)} ${m(y1 - L2 * .03)}Z`, fill(v.fin), fine) + P(`M0 ${m(top + L2 * .08)}L${m(half * .5)} ${m(y1 - L2 * .045)}L0 ${m(y1 - L2 * .025)}L${m(-half * .5)} ${m(y1 - L2 * .045)}Z`, fill(v.mark));
  s += `<path d="${q.d}" ${use} fill="none" ${pen}/>`;
  if (SPIN[id]) for (const [x, y] of !ONE.test(id) ? q.eng.map(e => [(e[0] + e[1]) / 2, e[2]]).filter(([x]) => Math.abs(x) > hw * 1.3 && q.eng.some(e => Math.abs((e[0] + e[1]) / 2 + x) < .6)) : [[0, y0 + .1]]) s += P(disc(m(x), m(y), SPIN[id]), fill(GLASS), 'fill-opacity=".14"') + P(box(x - SPIN[id], x + SPIN[id], y - .5 / u, y + .5 / u), GLASS);
  return `<g transform="scale(${u.toFixed(4)})">${s}</g>`;
}
/* helicopters: body with a big glass nose; l half length of cabin, w width, boom end of the tail, hubs [x, y, blade length, blades, direction] */
// widths as on the real aircraft, measured against the rotor, a tenth wider so that they can be seen
const HELI = {
  r22: { l: 10.08, w: 7.6, boom: 27, hub: [[0, -3, 25, 2, -1]], skid: 1, z: .98 }, b206: { l: 12.32, w: 7.6, boom: 29, hub: [[0, -4, 27, 2, -1]], skid: 1, z: 1 }, as350: { l: 12.88, w: 9, boom: 29, hub: [[0, -4, 27, 3, 1]], skid: 1, z: 1.02 },
  h145: { l: 14.56, w: 9, boom: 28, hub: [[0, -4, 27, 4, 1]], skid: 1, shroud: 1, z: 1.12 }, aw139: { l: 16.8, w: 9.8, boom: 31, hub: [[0, -4, 29, 5, 1]], pods: 1, z: 1.1 }, uh60: { l: 16.8, w: 9, boom: 32, hub: [[0, -4, 29, 4, -1]], pods: 1, dark: 1, z: 1.12 },
  ah64: { l: 15.68, w: 6.2, boom: 30, hub: [[0, -4, 28, 4, -1]], stub: 1, dark: 1, z: 1 }, ch47: { l: 26.88, w: 9, boom: 0, hub: [[0, -18, 21, 3, -1], [0, 18, 21, 3, 1]], dark: 1, z: 1.12 },
  v22: { l: 24.64, w: 7.4, boom: 24, hub: [[-22, -4, 13.4, 3, 1], [22, -4, 13.4, 3, -1]], tilt: 1, dark: 1, z: 1.1 }, gyro: { l: 10.08, w: 5.6, boom: 21, hub: [[0, -2, 23, 2, 1]], z: .98 },
};
/* helis.json: pictures of helicopters from Wikimedia Commons, body and rotor apart (make_helis.py, CREDITS.md) */
/* ART: the same kind of picture for an aeroplane (no blades): shown in place of the painted outline in the filled style */
const ART = {};
export const useHelis = l => { for (const [k, v] of Object.entries(l)) if (!v.hub.length) ART[k] = v; else HELI[k] = { art: v, hub: v.hub, l: v.long / 2, w: v.wide, tilt: v.hub.length > 1, z: 1 }; for (const [a, b] of [['B230', 'B222'], ['EH1', 'EH10'], ['AH1', 'HUCO'], ['H53S', 'H53'], ['T129', 'A129'], ['EC30', 'EC20'], ['B06T', 'B06'], ['OH58', 'B06'], ['B212', 'UH1'], ['B205', 'UH1'], ['UH1Y', 'B412'], ['S70', 'H60'], ['H65', 'AS65'], ['MH65', 'AS65'], ['B429', 'B430'], ['AS55', 'AS50'], ['BK17', 'EC45'], ['R66', 'R44'], ['A169', 'A139'], ['A189', 'A139'], ['A149', 'A139'], ['A119', 'A109'], ['B505', 'B06']]) if (HELI[b]) HELI[a] = HELI[b]; };
export const drawnHeli = t => !!HELI[t]?.art;
function heli(o, c) {
  if (o.art) return `<image href="${o.art.body}" x="-44" y="-44" width="88" height="88"/>`;
  const { col, line, w: sw, fill } = c, k = `stroke="${line}" stroke-width="${sw}"`, thin = `stroke="${line}" stroke-width="${n(sw * .6)}"`, dk = mix(col, '#0b1a2a', .34), h = o.w / 2, l = o.l, top = -l - 4, y2 = l - 4; let s = '';
  if (o.skid) s += P(both(m => round(m * (h + 1.4), -10, 1.1, 19, .5)), GLASS) + P(`M${n(-h - 1.4)} -5H${n(h + 1.4)}M${n(-h - 1.4)} 4H${n(h + 1.4)}`, 'none', `stroke="${GLASS}" stroke-width=".9"`);
  if (o.tilt) s += P(wing(jet(-5, 8, 23, 0, 7)), fill(col), k) + both(m => P(round(m * 22, -9, 6, 15, 2.6), fill(c.body), k)) + P(round(0, 20, 22, 5, 1.6), fill(col), k) + both(m => P(round(m * 10.4, 17, 2.4, 9, 1), fill(dk), thin));
  else if (o.boom) s += P(`M-1.8 ${y2 - 2}L-.8 ${o.boom}H.8L1.8 ${y2 - 2}Z`, fill(col), k) + P(round(0, o.boom - 8, 11, 2.2, .9), fill(dk), thin) + (o.shroud ? P(round(0, o.boom - 3, 3.2, 6.2, 1.5), fill(dk), k) : P(round(1.9, o.boom - 5, 1.1, 9.4, .5), GLASS) + P(round(0, o.boom - 3, 1.7, 5.4, .8), fill(dk), thin));
  if (o.stub) s += P(round(0, -2, 22, 4.4, 1.4), fill(dk), k) + both(m => P(round(m * 9.4, -4.6, 3.4, 8.4, 1.5), fill(c.body), thin));
  const cabin = o.boom && !o.tilt ? `M0 ${top}C${n(h * 1.05)} ${top} ${h} ${n(top + l * .75)} ${h} -4C${h} ${n(y2 - 2)} 2 ${y2} 1.6 ${y2 + 3}H-1.6C-2 ${y2} ${-h} ${n(y2 - 2)} ${-h} -4C${-h} ${n(top + l * .75)} ${n(-h * 1.05)} ${top} 0 ${top}Z` : round(0, -l - 2, o.w, 2 * l + 4, h * .8);
  s += P(cabin, fill(o.dark ? mix(col, '#ffffff', .18) : c.body), k) + (c.shine ? P(cabin, 'url(#hpr-tube)') : ''); const g = o.boom && !o.tilt ? top : -l - 2;
  s += P(`M${n(-h * .66)} ${n(g + 5.6)}Q${n(-h * .5)} ${n(g + 1.6)} 0 ${n(g + 1.4)}Q${n(h * .5)} ${n(g + 1.6)} ${n(h * .66)} ${n(g + 5.6)}Q0 ${n(g + 3.6)} ${n(-h * .66)} ${n(g + 5.6)}Z`, fill(GLASS));
  if (!o.tilt && o.boom) s += P(round(0, -7.4, o.w * .56, l + 1, 2), fill(col), thin); if (o.pods) s += both(m => P(round(m * o.w * .46, -4, 2.6, 7.6, 1.5), fill(dk), thin));
  if (!o.boom) s += P(round(0, -22, 7, 9, 3) + round(0, 13, 7, 10, 3), fill(col), thin);
  return s;
}
const BITS = {
  balloon: c => P(disc(0, 0, 21), c.fill(c.col), `stroke="${c.line}" stroke-width="${c.w}"`) + P('M0-21C-12-12-12 12 0 21C12 12 12-12 0-21Z', c.fill(c.body)) + P('M0-21C-4-10-4 10 0 21C4 10 4-10 0-21Z', c.fill(c.col)) + P(disc(0, 0, 3.4), c.fill(GLASS)),
  quad: c => P('M-13-13L13 13M13-13L-13 13', 'none', `stroke="${c.line}" stroke-width="4.4" stroke-linecap="round"`) + [[-14, -14], [14, -14], [-14, 14], [14, 14]].map(([x, y]) => P(disc(x, y, 8), c.fill(c.col), `stroke="${c.line}" stroke-width="${c.w}"`) + P(disc(x, y, 2.2), GLASS)).join('') + P(round(0, -8, 12, 16, 4), c.fill(c.body), `stroke="${c.line}" stroke-width="${c.w}"`) + P(disc(0, -3.4, 2.4), c.fill(GLASS)),
  unknown: c => P('M0-25C3-25 4.4-20 5-15L21 12C22 14.500 20 16.500 17.500 15.600L5 11.500L3.600 18L8.500 22.500C9 24 8 25 6.500 24.600L0 22.800L-6.500 24.600C-8 25-9 24-8.500 22.500L-3.600 18L-5 11.500L-17.500 15.600C-20 16.500-22 14.500-21 12L-5-15C-4.400-20-3-25 0-25Z', c.fill(c.col), `stroke="${c.line}" stroke-width="${c.w}"`) + P('M0-20C2-19 2.600-14 2.600-8V14L0 19L-2.600 14V-8C-2.600-14-2-19 0-20Z', c.fill(c.body)),
  car: c => truck(c, c.col), emergency: c => truck(c, '#d62f2f') + P('M-4.500 4H4.500M0-.500V8.500', 'none', 'stroke="#fff" stroke-width="2.600"'),
  mast: c => P('M0-15L15 0L0 15L-15 0Z', c.fill(c.body), `stroke="${c.line}" stroke-width="${c.w}"`) + P('M0-8L8 0L0 8L-8 0Z', c.fill(c.col)),
};
function truck(c, col) { const k = `stroke="${c.line}" stroke-width="${c.w}"`; return P(round(-8, -9, 3, 6, 1) + round(8, -9, 3, 6, 1) + round(-8, 6, 3, 6, 1) + round(8, 6, 3, 6, 1), GLASS) + P(round(0, -16, 15, 31, 3.4), c.fill(col), k) + P(round(0, -12.500, 11, 5, 1.600), c.fill(GLASS)) + P(round(0, -4, 11, 16, 1.800), c.fill(mix(col, '#ffffff', .2))); }
/* what the drawing covers, for placing: body [nose, tail, width], wings [front, rear, half span], and metres of real length */
const METRES = { a320: 37.6, b738: 39.5, a220: 37, a330: 63, b777: 70, b747: 70, a380: 73, g650: 30, challenger: 27, cj3: 16, atr72: 27, dash8: 30, kingair: 14, tbm: 12, sr22: 8, c172: 8.3, biplane: 8, c130: 30, c17: 53, b52: 48, f16: 15, f35: 16, glider: 7, a139: 14, uh60: 16, ch47: 16, v22: 17 };
export function outline(k) {
  const t = SHAPES[k]; if (t) { const u = enlarge(t), l = t.len * u / 2, s = t.span * u / 2, y = t.tip * u; return { body: [-l, l, Math.max(2 * t.h * u, 5.8)], wings: [Math.min(y - 3, -l * .3), Math.max(y + 5, l * .16), s], metres: t.len }; }
  const o = LIST[k], q = HELI[k], z = scaleOf(k); if (o) return { body: [o.b[0] * z, o.b[1] * z, o.b[2] * FAT * z], wings: [o.w.y * z, (o.w.y + Math.max(o.w.c, o.w.b + o.w.t)) * z, o.w.s * z], metres: METRES[k] };
  return q ? { body: [-31 * z, 32 * z, 12 * z], wings: [-28 * z, 22 * z, (q.tilt ? 36 : 27) * z], metres: q.art?.metres || 13 } : { body: [-24, 24, 34], wings: null, metres: 12 };
}
export const TYPES = [...Object.keys(LIST), ...Object.keys(HELI), ...Object.keys(BITS)], hubs = k => HELI[k]?.hub, scaleOf = k => LIST[k] || HELI[k] ? (LIST[k] || HELI[k]).z ?? 1 : 1;
/* style: cut live, thin or solid; w line weight; join; tint */
export function planeSvg(key, col, line, S = {}, look) {        // look: an airline's paint, livery() in paint.js
  const body = look?.body || '#f4f7fa'; col = look?.main || col;
  const cut = S.cut || 'live', o = LIST[key] || HELI[key], thin = cut === 'thin';
  const c = { col, look, key: key + (look ? '-p' : ''), shine: cut === 'live', body: cut === 'solid' && !look ? mix(col, '#ffffff', .12) : body, line: cut === 'live' ? line : mix(col, '#0b1a2a', .3), w0: .62 * (S.w ?? .9) / .9, w: n((look ? .85 : 1) * (S.w ?? .9) / .9 / scaleOf(key)), fill: v => thin ? S.tint ? mix(col, '#ffffff', .72) : '#ffffff' : cut === 'solid' && !look && v !== GLASS ? col : v };
  const g = SHAPES[key] ? real(key, c) : LIST[key] ? plane(o, c) : HELI[key] ? heli(o, c) : (BITS[key] || BITS.unknown)(c);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-44 -44 88 88" width="88" height="88" stroke-linejoin="${S.join || 'round'}">${c.shine ? SHINE : ''}<g transform="scale(${scaleOf(key)})">${g}</g></svg>`;
}
/* one set of blades, hub at 0, in the same box */
export function bladeSvg(key, i) {
  const art = HELI[key].art; if (art) return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-44 -44 88 88" width="88" height="88"><g><image href="${art.blades[i]}" x="-44" y="-44" width="88" height="88"/></g></svg>`;
  const [, , r, count] = HELI[key].hub[i]; let s = ''; for (let a = 0; a < count; a++) s += `<g transform="rotate(${360 / count * a})">${P(`M-.7-1.500L-.9 ${-r}Q0 ${-r - .9} .9 ${-r}L.7-1.500Z`, GLASS)}${P(`M-.88 ${-r + 3.6}H.88V${-r + 1.4}H-.88Z`, '#ffc53d')}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-44 -44 88 88" width="88" height="88"><g transform="scale(${scaleOf(key)})">${s}${P(disc(0, 0, 1.7), '#ffffff', `stroke="${GLASS}" stroke-width="1"`)}</g></svg>`;
}
