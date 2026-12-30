import test from 'node:test'; import assert from 'node:assert';
import { hits, Space, arrange, sizeAt, turned } from './live/place.js';
const r = (x, y, w, l, a = 0) => ({ x, y, w, l, a });
test('turned rectangles: crossing, apart, and corner boxes that only look close', () => {
  assert(hits(r(0, 0, 10, 50), r(0, 0, 10, 50, 90))); assert(!hits(r(0, 0, 10, 50), r(12, 0, 10, 50)));
  assert(!hits(r(0, 0, 6, 60, 45), r(22, 22, 6, 60, 45)) , 'parallel, side by side'); assert(hits(r(0, 0, 6, 60, 45), r(20, -20, 6, 60, 45)), 'same line');
});
test('nothing that is drawn overlaps, big ones win, the rest is counted at its blocker', () => {
  let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, list = Array.from({ length: 400 }, (_, i) => { const x = rnd() * 500, y = rnd() * 400, a = rnd() * 360; return { id: i, forms: [[r(x, y, 10, 45, a)], [r(x, y, 5, 5)]] }; });
  const { level, more, space } = arrange(list), drawn = list.filter(i => level.has(i.id)).map(i => i.forms[level.get(i.id)][0]);
  for (let i = 0; i < drawn.length; i++) for (let j = 0; j < i; j++) assert(!hits(drawn[i], drawn[j]));
  assert.equal(level.get(0), 0); assert.equal([...more.values()].flat().length + level.size, 400); assert(space.hit([drawn[3]]) != null);
});
test('a thing that was a dot needs some room more before it grows again', () => {
  const l = [{ id: 'a', forms: [[r(0, 0, 10, 10)]] }, { id: 'b', forms: [[r(11, 0, 10, 10)], [r(11, 0, 2, 2)]] }];
  assert.equal(arrange(l, new Map([['b', 0]])).level.get('b'), 0); assert.equal(arrange(l, new Map([['b', 1]])).level.get('b'), 1);
});
test('size follows the map layer: exact at whole zooms, never under the true size', () => {
  const base = z => .3 + z * .01; assert.equal(sizeAt(10, base, 1, 0), base(10)); assert(Math.abs(sizeAt(15, base, 1, 1e-4) - 1e-4 * 2 ** 15) < 1e-9); assert(Math.abs(sizeAt(15.5, base, 1, 1e-4) - 1e-4 * 2 ** 15.5) < 1e-9);
});
test('offset turns with the icon', () => { const [x, y] = turned(0, -10, 90); assert(Math.abs(x - 10) < 1e-9 && Math.abs(y) < 1e-9); });
