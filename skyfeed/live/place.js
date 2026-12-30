// Who gets drawn where: nothing on the map may cover its neighbour. Plain geometry in screen pixels, no DOM, tested by place.test.mjs.
const RAD = Math.PI / 180;
/* a rectangle is { x, y, w, l, a }: centre, width, length, and degrees clockwise from north */
export const turned = (x, y, a) => { const c = Math.cos(a * RAD), s = Math.sin(a * RAD); return [x * c - y * s, x * s + y * c]; };
export function hits(p, q, gap = 0) {         // separating axes
  const dx = q.x - p.x, dy = q.y - p.y, reach = (o, ux, uy) => { const c = Math.cos(o.a * RAD), s = Math.sin(o.a * RAD); return Math.abs(c * ux + s * uy) * o.w / 2 + Math.abs(-s * ux + c * uy) * o.l / 2; };
  for (const a of p.a === q.a ? [p.a] : [p.a, q.a]) { const c = Math.cos(a * RAD), s = Math.sin(a * RAD); for (const [ux, uy] of [[c, s], [-s, c]]) if (Math.abs(dx * ux + dy * uy) >= reach(p, ux, uy) + reach(q, ux, uy) + gap) return false; }
  return true;
}
const CELL = 64;
export class Space {
  grid = new Map();
  *cells(r, gap) { const c = Math.abs(Math.cos(r.a * RAD)), s = Math.abs(Math.sin(r.a * RAD)), hx = (r.w * c + r.l * s) / 2 + gap, hy = (r.w * s + r.l * c) / 2 + gap; for (let i = Math.floor((r.x - hx) / CELL); i <= Math.floor((r.x + hx) / CELL); i++) for (let j = Math.floor((r.y - hy) / CELL); j <= Math.floor((r.y + hy) / CELL); j++) yield i * 65536 + j; }
  hit(rects, gap = 0) { for (const r of rects) for (const k of this.cells(r, gap)) for (const [o, id] of this.grid.get(k) || []) if (hits(r, o, gap)) return id; return null; }
  add(rects, id) { for (const r of rects) for (const k of this.cells(r, 0)) { const l = this.grid.get(k); l ? l.push([r, id]) : this.grid.set(k, [[r, id]]); } }
}
/* list: most important first, each { id, forms: [rects or null, ...] } from the full picture down to a dot. All full pictures find a place first, then the smaller forms.
   level: id -> form drawn. more: id of the one in the way -> what it hides. `was` keeps things steady: going up a form takes 4 pixels of extra room. */
export function arrange(list, was = new Map(), space = new Space()) {
  const level = new Map(), more = new Map(), deep = Math.max(0, ...list.map(i => i.forms.length));
  for (let f = 0; f < deep; f++) for (const i of list) { if (level.has(i.id) || !i.forms[f]) continue; if (space.hit(i.forms[f], was.has(i.id) && was.get(i.id) > f ? 4 : 0) == null) { space.add(i.forms[f], i.id); level.set(i.id, f); } }
  for (const i of list) if (!level.has(i.id)) { const by = space.hit(i.forms[i.forms.length - 1]); more.has(by) ? more.get(by).push(i.id) : more.set(by, [i.id]); }
  return { level, more, space };
}
/* the map layer's icon-size, computed the same way MapLibre does between whole zooms: a fixed size far away, the true size once that is larger */
export const STOPS = Array.from({ length: 16 }, (_, i) => i + 3);
export function sizeAt(z, base, far, r) { z = Math.min(18, Math.max(3, z)); const a = Math.min(17, Math.floor(z)), v = q => Math.max(far * base(q), r * 2 ** q); return v(a) + (v(a + 1) - v(a)) * (2 ** (z - a) - 1); }
export const sizeRule = base => ['interpolate', ['exponential', 2], ['zoom'], ...STOPS.flatMap(z => [z, ['max', ['*', ['coalesce', ['get', 'far'], 1], base(z)], ['*', ['coalesce', ['get', 'r'], 0], 2 ** z]]])];
/* dots only: keep those at least d pixels from every dot kept before */
export function spread(list, d) {
  const grid = new Map(), out = []; for (const i of list) { const a = Math.floor(i.p.x / d), b = Math.floor(i.p.y / d); let free = true; for (let u = a - 1; free && u <= a + 1; u++) for (let v = b - 1; v <= b + 1; v++) { const q = grid.get(u * 65536 + v); if (q && Math.hypot(q.x - i.p.x, q.y - i.p.y) < d) { free = false; break; } } if (free) { grid.set(a * 65536 + b, i.p); out.push(i); } } return out;
}
