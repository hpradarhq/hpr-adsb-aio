"""Make shapes.json: true outlines of aircraft types, one unit = one metre, ready to be painted by planes.js.
Source: "Shapes SVG" by RexKramer1, GNU General Public License v3.0 (kept in the file and in README.md).
Needs Playwright: python3 make_shapes.py "/srv/monitor/icon/Shapes SVG" """
import asyncio, glob, json, os, re, sys
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
SKIP = set("AS32 AS65 BALL CVN-65 EC20 EC35 EC45 GAZL GYRO H47 H60 H64 LYNX MI24 NH90 R44 S61 TIGR UH1 Unidentified".split()) | {"V22 fast", "V22 slow", "B1 fast", "TOR fast"}   # helicopters have their own drawings, with turning rotors
MEASURE = r"""() => {
  const svg = document.querySelector('svg'), G = [...svg.querySelectorAll(':scope > g')].filter(g => g.querySelector('path')), name = g => (g.getAttribute('inkscape:label') || '').toLowerCase(), move = g => { const m = /translate\(([-\d.e]+)[ ,]+([-\d.e]+)/.exec(g.getAttribute('transform') || ''); return m ? [+m[1], +m[2]] : [0, 0]; };
  const hull = G.find(g => /pfade|outline|path|shape/.test(name(g))) || G[0], extra = G.filter(g => g !== hull), paths = [...hull.querySelectorAll('path')], [mx, my] = move(hull), B = paths.map(p => p.getBBox()), big = B.map((b, i) => [b.width * b.height, i]).sort((a, b) => b[0] - a[0])[0][1], b = B[big], main = paths[big];
  const cx = b.x + b.width / 2, n = 160, dx = Math.max(.04, b.width / 700), rows = [], pt = svg.createSVGPoint();
  for (let i = 0; i < n; i++) { const y = b.y + b.height * (i + .5) / n, runs = []; let on = null; for (let x = b.x - dx; x <= b.x + b.width + dx; x += dx) { pt.x = x; pt.y = y; const q = main.isPointInFill(pt); if (q && on == null) on = x; if (!q && on != null) { runs.push([on - cx, x - cx]); on = null; } } rows.push([y, runs]); }
  const mid = r => r.find(([a, c]) => a <= .05 && c >= -.05), half = rows.map(([, r]) => { const m = mid(r); return m ? (m[1] - m[0]) / 2 : 0; }), front = half.slice(n * .1 | 0, n * .2 | 0).sort((a, c) => a - c), h = front[front.length >> 1];
  const chains = []; let live = [];            // an engine is a run that starts out of nothing beside the body
  for (let i = 0; i < n; i++) { const [y, runs] = rows[i], m = mid(runs), next = []; for (const r of runs) { if (r === m) continue; const from = live.find(c => c.last[0] < r[1] && c.last[1] > r[0]), old = i && rows[i - 1][1].some(q => q[0] < r[1] && q[1] > r[0]); if (from) { from.last = r; from.x0 = Math.min(from.x0, r[0]); from.x1 = Math.max(from.x1, r[1]); from.y1 = y; next.push(from); } else if (!old) { const c = { last: r, x0: r[0], x1: r[1], y0: y, y1: y }; chains.push(c); next.push(c); } } live = next; }
  const eng = chains.filter(c => c.x1 - c.x0 < b.width * .14 && c.x1 - c.x0 > .25 && c.y1 - c.y0 > .3 && Math.abs(c.x0 + c.x1) / 2 < b.width * .42).map(c => [c.x0, c.x1, c.y0 - b.y - b.height / 2, c.y1 - b.y - b.height / 2]);
  const inside = rows.reduce((s, [, r]) => s + r.reduce((q, [a, c]) => q + c - a, 0), 0) / n / b.width, wide = rows.reduce((w, [y, r]) => r.length && Math.max(...r.map(q => q[1])) > w[0] ? [Math.max(...r.map(q => q[1])), y - b.y - b.height / 2] : w, [0, 0]);
  return { at: [cx, b.y + b.height / 2], len: b.height, span: b.width, h, eng, tip: wide[1], inside, d: paths.map(p => p.getAttribute('d')), lines: extra.flatMap(g => { const [x, y] = move(g); return [...g.querySelectorAll('path')].map(p => [p.getAttribute('d'), x - mx, y - my]); }) };
}"""
short = lambda d: re.sub(r"\s+", " ", re.sub(r"-?\d*\.?\d+(?:e-?\d+)?", lambda m: f"{float(m[0]):.3f}".rstrip("0").rstrip(".") or "0", d)).strip()
rnd = lambda v: [round(x, 2) for x in v]

async def main():
    out = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(); g = await b.new_page()
        for f in sorted(glob.glob(sys.argv[1] + "/*.svg")):
            k = os.path.basename(f)[:-4]
            if k in SKIP: continue
            text = open(f).read(); await g.set_content(text[text.index("<svg"):]); m = await g.evaluate(MEASURE)
            if m["inside"] < .05 or m["h"] <= .2: print("left out", k, round(m["inside"], 3), round(m["h"], 2)); continue
            out[k.split()[0]] = {"at": rnd(m["at"]), "len": round(m["len"], 1), "span": round(m["span"], 1), "h": round(m["h"], 2), "eng": [rnd(e) for e in m["eng"]], "tip": round(m["tip"], 1), "d": short(m["d"][0]), "more": [short(d) for d in m["d"][1:]], "lines": [[short(d), round(x, 3), round(y, 3)] for d, x, y in m["lines"]]}
        await b.close()
    data = {"source": "Aircraft outlines by RexKramer1 (Shapes SVG), GNU General Public License v3.0", "shapes": out}
    with open(HERE + "/shapes.json", "w") as f: json.dump(data, f, separators=(",", ":"))
    os.chmod(HERE + "/shapes.json", 0o644); print(len(out), "types", os.path.getsize(HERE + "/shapes.json"))
    for k in ("A20N", "B789", "A388", "CRJ9", "AT75", "C172", "B738", "F16", "GLF6"): print(k, {q: v for q, v in out[k].items() if q not in ("d", "lines", "more")})
if __name__ == "__main__": asyncio.run(main())
