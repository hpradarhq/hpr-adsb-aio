// Where the containers stand on a ship, in metres from the bow. A 40 foot box keeps its size on every ship: a longer ship has more bays, a wider one more rows. Tested by stowage.test.mjs.
export const BOX = { l: 12.19, w: 2.44, pitch: 2.5 };
export const across = beam => Math.floor((beam + .4) / BOX.pitch);      // boxes side by side
/* long: metres, from: where the bow deck ends, geared: with its own cranes. The bridge stands aft on a feeder, further forward on a big ship, and from 350 m bridge and funnel stand apart */
/* real: a dossier's bridge and funnel, as shares of the length from the bow; a bridge without a funnel place has the funnel right behind it */
export function stow(long, from, geared = false, real = {}) {
  const end = long - 5, small = long < 170, twin = real.house ? !!real.stack : long >= 350, at = real.house ? long * real.house : small ? end - 22 : long * (twin ? .33 : .74), house = [at, at + (small || !twin ? 11 : 13)], stackAt = twin ? long * (real.stack || .73) : house[1] + 1, stack = [stackAt, stackAt + (small || !twin ? 7 : 9)];
  const cranes = geared ? [.36, .68].map(q => from + (at - from) * q).map(y => [y, y + 4]) : [], bays = [], bridges = [], solid = [...cranes, house, stack].sort((a, b) => a[0] - b[0]);
  let a = from; for (const [p, q] of [...solid, [end + 1.2, end]]) {
    const room = p - 1.2 - a, n = Math.max(0, Math.floor((room + 1.3) / (BOX.l + 1.3))), gap = n > 1 ? Math.min(3, (room - n * BOX.l) / (n - 1)) : 0, y0 = a + (room - n * BOX.l - (n - 1) * gap) / 2;
    for (let i = 0; i < n; i++) { const y = y0 + i * (BOX.l + gap); bays.push([y, y + BOX.l]); if (i) bridges.push([y - gap / 2 - .4, y - gap / 2 + .4]); }      // lashing bridges between the bays
    a = q + 1.2;
  }
  return { house, stack, cranes, bays, bridges };
}
