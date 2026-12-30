import test from 'node:test'; import assert from 'node:assert/strict';
import { ships, ahead, shipKind, thin, planeIcon, shipIcon, nose } from './live/data.js';
test('ship position and name', () => {
  const b = new Uint8Array(63), v = new DataView(b.buffer);
  b[0] = 1; v.setUint32(1, 574001180, true); v.setInt32(5, 106.5 * 6e5, true); v.setInt32(9, 20.5 * 6e5, true); v.setUint16(13, 95, true); v.setUint16(15, 900, true); v.setUint16(17, 511, true);
  b[19] = 5; v.setUint32(20, 574001180, true); b[24] = 70; b.set(new TextEncoder().encode('HAIAN VIEW'), 25);
  const m = new Map(); ships(b, m); const s = m.get('sea:574001180');
  assert.deepEqual([s.lon, s.lat, s.speed, s.course, s.hdg, s.name, shipKind(s.shiptype)], [106.5, 20.5, 9.5, 90, null, 'HAIAN VIEW', 'cargo']);
});
test('a cut or unknown frame stops quietly', () => { const m = new Map(); ships(new Uint8Array([1, 2, 3]), m); ships(new Uint8Array([99]), m); assert.equal(m.size, 0); });
test('moves along its course and never far', () => {
  const t = { lon: 100, lat: 0, speed: 360, course: 0 };
  assert.ok(Math.abs(ahead(t, 10)[1] - 1 / 60) < 1e-9); assert.deepEqual(ahead(t, 30), ahead(t, 9999)); assert.deepEqual(ahead({ ...t, course: null }, 9), [100, 0]);
});
test('thinning keeps the view and one ship per cell', () => {
  const l = [{ lat: 1, lon: 1 }, { lat: 1.001, lon: 1.001 }, { lat: 9, lon: 9 }, { lat: 50, lon: 1 }];
  assert.deepEqual(thin(l, [0, 10, 0, 10], 100, 100), [l[0], l[2]]);
});
test('icons by type, then category, then a guess', () => {
  const p = (type, cat, alt = 1000) => planeIcon({ type, cat, alt });
  assert.deepEqual([p('A21N', ''), p('B77W', ''), p('R44', ''), p('ZZZZ', 'A7'), p('', '', 35000), p('', ''), p('', 'C1')], ['a320', 'b777', 'r22', 'as350', 'a320', 'unknown', 'vehicle']);
  assert.deepEqual([shipIcon({ shiptype: 71, long: 300 }), shipIcon({ shiptype: 70 }), shipIcon({ shiptype: 52 }), shipIcon({})], ['container', 'general', 'tug', 'workboat']);
});
test('a real buoy message and a real ship size', () => {
  const hex = h => new Uint8Array(h.match(/../g).map(x => parseInt(x, 16))), sea = new Map(), marks = new Map();
  ships(hex('1531a72a3b004728ab002780270252454620504f494e54205641535341524f475200' + '05e0b5da0c254c41445920414e4e204d4147454500000000000039484132373735125e0f001c001600060400'), sea, marks);
  const m = [...marks.values()][0]; assert.equal(m.name, 'REF POINT VASSAROGR'); assert.equal(m.lat.toFixed(2) + ',' + m.lon.toFixed(2), '60.24,18.69');
  const s = [...sea.values()][0]; assert.deepEqual([s.name, s.long, s.beam], ['LADY ANN MAGEE', 50, 10]);
});
test('the nose: true heading, then track, and the autopilot target last', () => {
  const f = o => nose({ hdg: null, course: null, mag: null, sel: null, speed: 400, ...o });
  assert.deepEqual([f({ hdg: 90, course: 95 }), f({ sel: 0, course: 158 }), f({ sel: 40 }), f({ mag: 12, sel: 40 }), f({})], [90, 158, 40, 12, 0]);
  assert.equal(f({ hdg: 344, course: 221, speed: 70 }), 221); assert.equal(f({ hdg: 344, course: 221, speed: 5 }), 344); assert.equal(f({ hdg: 359, course: 2 }), 359);
});
test('types seen in real traffic that had no shape', () => {
  const p = (type, more = {}) => planeIcon({ type, cat: '', alt: 1000, speed: 90, ...more });
  assert.deepEqual(['B712', 'E545', 'E550', 'E45X', 'T206', 'P208', 'B190', 'HDJT', 'C919', 'TEX2', 'G109', 'TWR', 'GND', 'BALL'].map(k => p(k)), ['challenger', 'challenger', 'challenger', 'challenger', 'c172', 'c172', 'kingair', 'cj3', 'a320', 'tbm', 'glider', 'vehicle', 'vehicle', 'balloon']);
  assert.deepEqual([p('XYZ1'), p('XYZ1', { speed: 400, alt: 9000 })], ['sr22', 'unknown']);
});

import { planeIcon as iconOf } from './live/data.js';
test('a helicopter is never drawn as an aeroplane', () => { assert.equal(iconOf({ type: 'G2CA', alt: 900, speed: 80 }), 'r22'); assert.equal(iconOf({ type: 'GX99', cat: 'A7', alt: 900, speed: 80 }), 'as350'); assert.equal(iconOf({ type: 'MU2', cat: 'A7', alt: 9000, speed: 200 }) === 'as350', false); assert.equal(iconOf({ type: 'GLF6', cat: 'A3', alt: 40000, speed: 480 }), 'g650'); });
