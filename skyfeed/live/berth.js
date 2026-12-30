// How a ship at rest lies when AIS has not sent its heading: the way its hull fits in the water, so along the quay. An estimate, no DOM, tested by berth.test.mjs.
const RAD = Math.PI / 180, STEP = 3, GRID = 192;
export const gap = (a, b) => Math.abs((a - b + 540) % 360 - 180);
const ALONG = [-.48, -.36, -.24, -.12, 0, .12, .24, .36, .48], SPOTS = ALONG.flatMap(y => [-.42, .42].map(x => [x, y]));      // along both sides of the hull
const SHIFTS = [0]; for (let d = 4; d <= 60; d += 4) SHIFTS.push(d, -d);
/* s: { lon, lat, l, w, ahead, right } metres, the antenna and where the middle lies from it. seas: polygons, each a list of rings. hint: degrees, used where the water leaves a choice */
export function lie(s, seas, hint) {
  const kx = 1 / (111320 * Math.cos(s.lat * RAD)), ky = 1 / 111320, reach = 1.1 * s.l, cell = 2 * reach / GRID, wetAt = new Uint8Array(GRID * GRID); let any = false;      // the water around the ship, painted once on a small grid
  for (const rings of seas) { const rows = new Map();
    for (const ring of rings) for (let i = 1; i < ring.length; i++) { const y0 = ((ring[i - 1][1] - s.lat) / ky + reach) / cell - .5, y1 = ((ring[i][1] - s.lat) / ky + reach) / cell - .5; if (y0 === y1 || y0 < 0 && y1 < 0 || y0 >= GRID && y1 >= GRID) continue;
      const x0 = ((ring[i - 1][0] - s.lon) / kx + reach) / cell - .5, x1 = ((ring[i][0] - s.lon) / kx + reach) / cell - .5, up = Math.min(GRID - 1, Math.ceil(Math.max(y0, y1)) - 1);
      for (let y = Math.max(0, Math.ceil(Math.min(y0, y1))); y <= up; y++) { const x = x0 + (y - y0) / (y1 - y0) * (x1 - x0), r = rows.get(y); r ? r.push(x) : rows.set(y, [x]); } }
    for (const [y, r] of rows) { r.sort((a, b) => a - b); for (let i = 1; i < r.length; i += 2) { const a = Math.max(0, Math.ceil(r[i - 1])), b = Math.min(GRID - 1, Math.floor(r[i])); if (b >= a) { wetAt.fill(1, y * GRID + a, y * GRID + b + 1); any = true; } } } }
  if (!any) return hint;
  const at = v => Math.min(GRID - 1, Math.max(0, Math.round((v + reach) / cell - .5))), wet = (x, y) => wetAt[at(y) * GRID + at(x)];
  /* positions and quays are some metres off, so ask of each direction: how far aside must the hull move to float? */
  const n = 360 / STEP, need = Array.from({ length: n }, (_, i) => { const c = Math.cos(i * STEP * RAD), z = Math.sin(i * STEP * RAD), pts = SPOTS.map(([u, v]) => { const r = s.right + u * s.w, a = s.ahead + v * s.l; return [r * c + a * z, a * c - r * z]; });
    let low = 1e9; for (const d of SHIFTS) { if (Math.abs(d) >= low) break; let k = Math.abs(d); for (const [x, y] of pts) if (!wet(x + d * c, y - d * z)) { k += 12; if (k >= low) break; } if (k < low) low = k; } return low; });
  const low = Math.min(...need) + 3, first = need.findIndex(k => k > low); if (first < 0) return hint;
  const runs = []; for (let i = 1; i <= n; i++) { const at = first + i; if (need[at % n] > low) continue; const r = runs.at(-1); r && r[1] === at - 1 ? r[1] = at : runs.push([at, at]); }
  /* alongside means the same distance to the quay from bow to stern: the most even direction from a to b, null where no quay is near */
  const even = (a, b) => {
    let got = null;
    for (let i = a; i <= b; i += 1 / 3) for (const m of [-1, 1]) {
      const c = Math.cos(i * STEP * RAD), z = Math.sin(i * STEP * RAD), out = ALONG.map(v => { const y = s.ahead + v * s.l; let d = -s.w; while (d < 120 && wet((s.right + m * d) * c + y * z, y * c - (s.right + m * d) * z)) d += 2; return d; }).sort((p, q) => p - q), mid = out[4];
      if (mid >= 100) continue;
      const bad = out.reduce((k, d) => k + Math.min(40, Math.abs(d - mid)), 0) + mid * .2 + (gap(hint, i * STEP) > 90 ? 4 : 0);      // the hint only says which end is the bow
      if (!got || bad < got[0]) got = [bad, i * STEP];
    }
    return got;
  };
  let best = null; for (const [a, b] of runs) { const along = even(a, b), mid = along?.[1] ?? (a + b) / 2 * STEP, half = (b - a) / 2 * STEP, off = gap(hint, mid), to = along != null || half <= 75 ? mid : off <= half ? hint : mid + Math.sign((hint - mid + 540) % 360 - 180) * half, d = along ? along[0] : 1000 + gap(hint, to); if (!best || d < best[0]) best = [d, to]; }
  return (best[1] % 360 + 360) % 360;
}
