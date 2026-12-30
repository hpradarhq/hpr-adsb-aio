/* The names on the map, one look for each kind: aircraft a small tag with the airline's colour, ships slanted as on a sea chart, airports a dark code plate, ports and lights plain and quiet. */
const PAPER = '#f6fafb', INK = '#17324a', SOFT = '#48647a', SEA = '#0e4a70', PICK = '#a3195b';
const KEEP = new Set('MSC USG CMA CGM ONE OOCL COSCO CSCL HMM ZIM MOL NYK YM APL SITC KMTC PIL TS BW LNG LPG MV MT MY SY SV FV HMS USS USCG USNS VIMC VTB VSP BBC SFL NS CL GSL AS TB II III IV VI VII VIII IX XI XII XIV XV XVI'.split(' ')), SMALL = new Set('OF THE AND DE DU LA LE DEL DER VAN VON'.split(' '));
/* 'EVER LEARNED' -> 'Ever Learned'; initials, numbers and names already in small letters stay as they are */
export const nice = s => /\p{Ll}/u.test(s) ? s : s.replace(/^(TB|MV|MT|KM|TK)\.(?=\p{Lu})/u, '$1. ').split(' ').map((w, i) => KEEP.has(w.replace(/\.$/, '')) || /\d|\//.test(w) || !/[AEIOUYÀ-Ỹ]/.test(w) && !/^(ST\.?|MR|MRS|DR)$/.test(w) ? w : i && SMALL.has(w) ? w.toLowerCase() : w.toLowerCase().replace(/(^|[-.(])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())).join(' ');
/* 'HVN616' -> ['HVN', '616']; a registration used as call sign stays whole */
export const split = (s, reg = '') => { const m = reg.replace(/-/g, '') !== s && /^([A-Z]{3})(\d\w*)$/.exec(s); return m ? [m[1], m[2]] : ['', s]; };
export function wrap(s, width, max) {
  if (width(s) <= max) return [s]; const out = ['']; for (const w of s.split(' ')) { const t = (out.at(-1) + ' ' + w).trim(); if (width(t) <= max || !out.at(-1)) out[out.length - 1] = t; else out.push(w); }
  if (out.length <= 2 && width(out.at(-1)) <= max) return out; let b = out.slice(1).join(' ') || out[0]; while (b.length > 1 && width(b + '…') > max) b = b.slice(0, -1).trimEnd(); return out.length > 1 ? [out[0], b + '…'] : [b + '…'];
}
const LOOK = {                                // font of the name, of the line below, colours; plate: drawn on a plate
  air: { font: '700 15px Head', under: '600 12px Text', plate: PAPER, ink: INK }, sea: { font: 'italic 600 13px Text', ink: SEA, max: 140 }, field: { font: '700 13px Head', under: '600 13px Text', ink: '#fff', plate: INK, max: 130 }, port: { font: '600 13px Text', ink: '#0b5f8e', max: 130 }, mark: { font: 'italic 13px Text', ink: SOFT, max: 130 } };
export const fonts = () => Promise.all(Object.values(LOOK).flatMap(l => [l.font, l.under]).filter(Boolean).map(f => document.fonts.load(f, 'Aạ1').catch(() => {})));
let pen; const sizes = new Map(), wide = (font, s) => { pen ||= document.createElement('canvas').getContext('2d'); pen.font = font; return pen.measureText(s).width; };
/* where everything goes; key is kind~name~second line~airline letters~chosen, all encoded */
export const keyOf = (kind, name, sub = '', lead = '', pick = false) => [kind, encodeURIComponent(name), encodeURIComponent(sub), lead, pick ? 1 : 0].join('~');
export function plan(key) {
  if (sizes.has(key)) return sizes.get(key); const [kind, a, b, lead, pick] = key.split('~'), name = decodeURIComponent(a), sub = decodeURIComponent(b), l = LOOK[kind]; let p;
  if (kind === 'air') { const gap = lead ? 2 : 0, w1 = wide(l.font, lead) + gap + wide(l.font, name), w2 = sub ? wide(l.under, sub) : 0; p = { w: Math.ceil(Math.max(w1, w2)) + 15, h: sub ? 35 : 20 }; }
  else if (kind === 'field') { const w1 = wide(l.font, name) + 10, rows = sub ? wrap(sub, s => wide(l.under, s), l.max) : []; p = { w: Math.ceil(Math.max(w1, ...rows.map(r => wide(l.under, r) + 6))), h: 18 + rows.length * 16, rows, plate: w1 }; }
  else { const rows = wrap(name, s => wide(l.font, s), l.max); p = { w: Math.ceil(Math.max(...rows.map(r => wide(l.font, r)))) + 8, h: rows.length * 15 + 4, rows }; }
  if (sizes.size > 4000) sizes.clear(); p = { ...p, kind, name, sub, lead, pick: pick === '1' }; sizes.set(key, p); return p;
}
export function paint(key, color, sharp) {
  const p = plan(key), l = LOOK[p.kind], c = document.createElement('canvas'); c.width = Math.ceil(p.w * sharp); c.height = Math.ceil(p.h * sharp); const g = c.getContext('2d', { willReadFrequently: true }); g.scale(sharp, sharp); g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
  const plate = (x, y, w, h, fill, r = 3) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); }, put = (s, x, y, ink, font, halo) => { g.font = font; if (halo) { g.strokeStyle = PAPER; g.globalAlpha = .92; g.lineWidth = 3.4; g.strokeText(s, x, y); g.globalAlpha = 1; } g.fillStyle = ink; g.fillText(s, x, y); };
  if (p.kind === 'air') {
    const on = p.pick; plate(0, 0, p.w, p.h, on ? INK : '#17324a40', 4); if (!on) plate(.75, .75, p.w - 1.5, p.h - 1.5, l.plate, 3.4);
    g.save(); g.beginPath(); g.roundRect(on ? 0 : .75, on ? 0 : .75, p.w, p.h - (on ? 0 : 1.5), 3.4); g.clip(); g.fillStyle = on ? PICK : color; g.fillRect(0, 0, 4.5, p.h); g.restore();
    let x = 9; if (p.lead) { put(p.lead, x, 15.4, on ? '#b9cfdd' : '#5b7488', l.font); x += wide(l.font, p.lead) + 2; } put(p.name, x, 15.4, on ? '#fff' : l.ink, l.font); if (p.sub) put(p.sub, 9, 29.5, on ? '#d5e3ec' : SOFT, l.under);
  } else if (p.kind === 'field') {
    const x = (p.w - p.plate) / 2; plate(x, 0, p.plate, 17, p.pick ? PICK : l.plate); put(p.name, x + 5, 13.2, l.ink, l.font); p.rows.forEach((r, i) => put(r, (p.w - wide(l.under, r)) / 2, 30 + i * 16, INK, l.under, true));
  } else p.rows.forEach((r, i) => put(r, (p.w - wide(l.font, r)) / 2, 13.5 + i * 15, p.pick ? PICK : l.ink, l.font, true));
  return g.getImageData(0, 0, c.width, c.height);
}
