import test from 'node:test'; import assert from 'node:assert/strict'; import { calm } from './live/ground.js';
const l = (id, type, extra = {}) => ({ id, type, paint: {}, ...extra });
test('calm ground: street names, road numbers, villages, houses and rails go; cities, rivers, runways stay', () => {
  for (const [id, type] of [['highway-name-minor', 'symbol'], ['highway-shield-non-us', 'symbol'], ['road_shield_us', 'symbol'], ['label_village', 'symbol'], ['label_other', 'symbol'], ['building', 'fill'], ['railway', 'line'], ['highway_path', 'line'], ['airport', 'symbol']]) assert.equal(calm(l(id, type)).hide, true, id);
  for (const [id, type] of [['label_city', 'symbol'], ['label_town', 'symbol'], ['water', 'fill'], ['water_name_line_label', 'symbol'], ['aeroway-runway', 'line'], ['highway_major_inner', 'line'], ['road_pier', 'line'], ['background', 'background']]) assert.notEqual(calm(l(id, type)).hide, true, id);
});
test('small roads fade in late and stay faint', () => { const p = calm(l('highway_minor', 'line')).paint['line-opacity']; assert.equal(p.at(-1) <= .5, true); assert.equal(p[3] >= 12, true); });
test('names on the ground end before the close zooms', () => { assert.equal(calm(l('label_town', 'symbol')).to <= 14, true); assert.equal(calm(l('water_name_point_label', 'symbol')).to <= 12, true); });
