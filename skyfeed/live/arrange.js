// General arrangement of a cargo ship by its trade, in metres from the bow: superstructure, holds, cranes, tanks. Container ships have their own (stowage.js). Tested by arrange.test.mjs.
/* typical length when a ship sends none */
export const USUAL = { container: 300, bulk: 190, general: 120, mpp: 140, tanker: 180, gas: 160, pctc: 190 };
const small = long => Math.min(1, Math.max(0, (long - 80) / 40));      // 0 for a coaster up to 80 m, 1 from 120 m, even in between
/* length of the superstructure as a share of the ship: 15 % suits only small ships, modern crews are small, so 13 % falling to 10 % (the owner, ship design engineer, 29 Dec 2026) */
/* small bulk and general cargo ships: 11 %, after the owner's sample of 73 x 16 m with 8 m */
export const houseShare = (long, kind) => /^(bulk|general)$/.test(kind) && long < 120 ? .11 + .02 * small(long) : long <= 100 ? .15 : long <= 120 ? .15 - (long - 100) * .001 : Math.max(.1, .13 - (long - 120) * .03 / 110);
/* where hold 1 starts, as a share of the length from the stem: coasters 12-10 %, ocean-going ships 10-8 % (collision bulkhead at 0.05-0.08 L from the forward perpendicular; the owner, 29 Dec 2026) */
export const bowShare = long => long <= 90 ? .12 : long <= 150 ? .12 - (long - 90) * .02 / 60 : Math.max(.08, .1 - (long - 150) * .02 / 140);
/* holds and hatch openings: the owner's numbers by deadweight, 29 Dec 2026 (mini-bulker 1-3, Handysize to Supramax 5, Panamax to Capesize 7-9); the lengths that go with them are ours */
const HOLDS = { bulk: l => l < 60 ? 1 : l < 95 ? 2 : l < 115 ? 3 : l < 210 ? 5 : l < 250 ? 7 : 9, general: l => l < 60 ? 1 : l < 130 ? 2 : l < 160 ? 3 : 4, mpp: l => l < 110 ? 2 : l < 170 ? 3 : 4 };
const CRANES = { bulk: (l, n) => l < 90 ? 0 : l < 210 ? n - 1 : 0, general: l => l < 90 ? 0 : 2, mpp: l => l < 150 ? 2 : 3 }, OPEN = { bulk: .62, general: .8, mpp: .85 }, WIDE = { bulk: .54, general: .7, mpp: .8 };
/* a coaster opens nearly the whole hold; both numbers from the owner: the larger the better */
const COASTER = { long: .95, wide: .92 }, open = (kind, long, usual, at) => kind === 'mpp' ? usual : at + (usual - at) * small(long);
/* boats: 'rafts' (life rafts and one rescue boat: coasters under 100 m), 'sides' (a lifeboat on each side), or one at the stern, the number being its place across (-1 port side, 0 middle) */
export const boatsOf = (kind, long) => long < 100 && /^(bulk|general|mpp)$/.test(kind) ? 'rafts' : kind === 'bulk' ? 0 : 'sides';
/* aft: the after side of the superstructure. real: a dossier (house as a share of the length, houseLong and holdLong in metres, hatchWide as a share of the beam, hatchLong of the hold) */
export function arrange(kind, long, aft, real = {}) {
  const from = long * bowShare(long), H = real.houseLong || long * houseShare(long, kind), h0 = real.house ? long * real.house : aft - H, h1 = Math.min(long - 4, h0 + H), house = [h0, h1], stack = [h0 + (h1 - h0) * .58, h0 + (h1 - h0) * .84], wing = [h0 + H * .1, h0 + H * .25], to = h0 - Math.max(2, long * .018), room = to - from;
  const out = { house, stack, wing, cargo: [from, to], holds: [], cranes: [], tanks: [], over: 0 };
  if (HOLDS[kind]) {
    const list = real.holdLong?.length ? real.holdLong : null, n = list ? list.length : real.holds ?? HOLDS[kind](long), sum = list ? list.reduce((a, b) => a + b, 0) : room, each = list || Array(n).fill(room / n), k = Math.min(1, room / sum); out.over = Math.max(0, sum - room);
    let a = to - sum * k; for (const l of each) { const b = a + l * k, gap = (b - a) * (1 - (real.hatchLong || open(kind, long, OPEN[kind], COASTER.long))) / 2; out.holds.push({ from: a, to: b, hatch: [a + gap, b - gap], wide: real.hatchWide || open(kind, long, WIDE[kind], COASTER.wide) }); a = b; }      // measured from the engine room forward: what is left over goes to the bow
    const most = real.cranes ?? CRANES[kind](long, n), between = out.holds.slice(1).map(h => h.from), spots = most > between.length ? [out.holds[0].from, ...between] : between, c = Math.min(most, spots.length);      // cranes stand on the bulkheads
    for (let i = 0; i < c; i++) out.cranes.push(spots[Math.round((i + .5) * spots.length / c - .5)]);
  }
  if (kind === 'gas') { const type = real.tank || (long < 180 ? 'cylinder' : 'membrane'), n = type === 'cylinder' ? long < 105 ? 2 : 3 : 4, l = room / n; out.type = type; for (let i = 0; i < n; i++) out.tanks.push([from + i * l + l * .05, from + (i + 1) * l - l * .05]); }
  return out;
}
/* car carrier (PCTC) from above, after HYPERION LEADER, 190 x 28.2 m: from, to in per cent of the length from the bow, then in per cent of the beam from port. Measured on the owner's aerial photo, flattened with the ship's own parallel lines (29 Dec 2026), good to about 2 %; the side ramp is from the owner's table, no photo shows it */
export const CARS = {
  house: [4.5, 21, 20, 84], block: [21.5, 37.5, 23, 60], casing: [37.5, 76.5, 42, 55], cross: [75, 76.5, 55, 98], box: [70, 75, 80, 98], pad: [77.5, 90, 62, 98], funnel: [82, 85.5, 82, 94], cabin: [86, 88.5, 84, 96], flat: [80.5, 85, 57, 64], side: [51.6, 55.8, 97, 100],
  vents: [[24.4, 32.8, 2, 13], [69.6, 73.8, 2, 13], [76.3, 79.7, 2, 13], [81.6, 83.3, 2, 13], [85.1, 86.8, 2, 13], [89.8, 91.4, 2, 13], [96.2, 99, 4, 17], [24.8, 32.1, 87, 98]],
  circle: [40.5, 82], mast: [53.7, 58], post: [87.2, 37], slots: [[93, 43, 96.5, 57], [90.3, 76, 93.7, 87]], cut: [94, 60], boats: 12.5 };      // cut: the starboard quarter is cut off from 94 % of the length to 60 % of the beam, there the stern ramp hangs
