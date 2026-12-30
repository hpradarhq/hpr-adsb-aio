"""Make helis.json: helicopters from Wikimedia Commons drawings, body and rotor apart so that the rotor can turn.
Two steps, because Playwright and Pillow, numpy, scipy need not be in the same Python:
  python-with-playwright make_helis.py shoot /srv/monitor/icon/heli /tmp/helis    then    python3 make_helis.py build /tmp/helis
Authors and licences: CREDITS.md."""
import asyncio, base64, glob, io, json, math, os, random, sys
HERE, BOX = os.path.dirname(os.path.abspath(__file__)), 352
INK = (23, 50, 74)
# type: file, rotor groups, blades, body colour, metres of body length
LIST = {"A129": ("Augusta_A129", ["g3"], 5, (142, 153, 140), 12.3), "EH10": ("Augusta_Westland_AW101", ["g3"], 5, (150, 162, 172), 19.5), "B222": ("Bell_222_1", ["g3994"], 2, (246, 160, 92), 12.9),
        "HUCO": ("Bell_AH-1J", ["g4187"], 2, (142, 153, 140), 13.6), "AH1Z": ("Bell_AH-1Z_Viper", ["g205"], 4, (142, 153, 140), 13.9), "H6": ("Boeing_MH-6_1", ["g4771"], 6, (120, 134, 146), 7.5),
        "H53": ("Sikorsky_CH-53D_Sea_Stallion", ["g22"], 6, (142, 153, 140), 20.5), "V22": ("V22", ["g4078-4", "g4078-4-2"], 3, (140, 152, 162), 17.5),
        # three-view drawings: the last entry names the groups of the view from above
        "H500": ("H500", ["g4771"], 5, (246, 160, 92), 7.0, ["g4126"])}
# three-view drawings whose blades are cut short or cover the body: groups of the top view, groups to hide, the frame the numbers refer to, hub and blade length in that frame (measured in the drawing), nose to the left?, blades, colour, metres
CLEAN = {"B407": ("g4809-0", ["g4364", "g6096"], "g4809-0", (.428, .375), .436, 0, 4, (246, 160, 92), 9.9), "B06": ("g4414", ["g4364"], "g4414", (.155, .355), .373, 0, 2, (246, 160, 92), 9.5),
         "EC35": ("g4014", ["g3961", "g3970"], "g4014", (.335, .3375), .46, 1, 4, (246, 160, 92), 10.2), "EC20": ("g4111", ["g3976", "g4004", "g3986"], "g4111", (.4675, .2925), .528, 0, 3, (246, 160, 92), 9.6),
         "EC55": ("g4532", ["path4408", "path4412", "path4414", "path4416", "path4418"], "g4497", (.395, .317), .465, 1, 5, (246, 160, 92), 12.7), "AS65": ("g4944", ["g4445"], "g4554", (.145, .35), .485, 0, 4, (246, 160, 92), 11.6),
         "B412": ("g5700", ["path4814", "path4814-6", "path4271", "path4273"], "g5700", (.287, .333), .45, 0, 4, (246, 160, 92), 12.9), "UH1": ("g4740", ["path4814", "path4814-6"], "g4740", (.127, .418), .41, 0, 2, (142, 153, 140), 12.8),
         "H60": ("g4039", ["g3914", "g3968", "path3956"], "g4039", (.29, .3625), .418, 0, 4, (120, 134, 146), 15.4), "B430": ("g4384", ["g4187", "g4212", "g4234", "g4220"], "g4384", (.187, .328), .5, 0, 4, (246, 160, 92), 13.4),
         # an aeroplane: no blades; -1 = nose to the right
         "H47": ("body", [], "body", (.126, .5), .588, 0, 3, (104, 116, 80), 15.5), "A10": ("g12339", [], "g12339", (.46, .5), 0, -1, 0, (126, 140, 151), 16.3)}
from make_heli_drawings import TYPES as OWN      # our own drawings; the hub and the size are read from the picture
CLEAN.update({k: ("body", [], "body", None, v["rotor"] / 2, 0, v["blades"], (246, 160, 92), v["long"]) for k, v in OWN.items()})
# two rotors: where they turn, from the middle of the frame, and how wide the picture must be (1.5 for the rest)
TWIN = {"H47": ([(0, -.364), (0, .368)], 2.1)}
# parts in a colour of their own, on the 1400 px picture of the top view; those with True are mirrored
PARTS = {"A10": [((92, 106, 117), True, [(583, 790), (583, 910), (597, 953), (652, 950), (653, 845), (664, 800), (660, 779), (590, 779)]), ((20, 34, 48), True, [(589, 775), (658, 775), (664, 785), (584, 785)]), ((40, 50, 60), True, [(609, 953), (638, 953), (634, 966), (613, 966)]),
                 ((38, 78, 112), False, [(685, 353), (715, 353), (724, 408), (725, 422), (718, 521), (682, 521), (675, 422), (676, 408)])]}

if sys.argv[1] == "build":
    import numpy as np
    from PIL import Image
    from scipy.ndimage import binary_closing, binary_erosion, binary_fill_holes, label

def circle(points):
    """smallest circle around the blade tips: its centre is the hub"""
    def two(a, b): return ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, math.dist(a, b) / 2)
    def three(a, b, c):
        d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]))
        if abs(d) < 1e-9: return max((two(a, b), two(a, c), two(b, c)), key=lambda q: q[2])
        s = [p[0] ** 2 + p[1] ** 2 for p in (a, b, c)]; x = (s[0] * (b[1] - c[1]) + s[1] * (c[1] - a[1]) + s[2] * (a[1] - b[1])) / d; y = (s[0] * (c[0] - b[0]) + s[1] * (a[0] - c[0]) + s[2] * (b[0] - a[0])) / d; return (x, y, math.dist((x, y), a))
    out = lambda c, p: math.dist(c[:2], p) > c[2] + 1e-6; random.Random(1).shuffle(points); c = (*points[0], 0)
    for i, p in enumerate(points):
        if out(c, p):
            c = (*p, 0)
            for j, q in enumerate(points[:i]):
                if out(c, q):
                    c = two(p, q)
                    for r in points[:j]:
                        if out(c, r): c = three(p, q, r)
    return c

def edge(im):
    a = np.asarray(im.getchannel("A")) > 90; rows = np.flatnonzero(a.any(1)); return [p for y in rows for x in [np.flatnonzero(a[y])] for p in ((int(x[0]), int(y)), (int(x[-1]), int(y)))]

def filled(im, color, whole=True):
    """the drawing over its own silhouette: whatever cannot be reached from outside is body; black lines become ink, white becomes the body colour with a light along the middle"""
    p = np.asarray(im).astype(float); a = p[..., 3:] / 255; drawn = a[..., 0] > .24; inside = binary_fill_holes(drawn | binary_closing(np.pad(drawn, 9), np.ones((9, 9)))[9:-9, 9:-9])
    if whole: part, _ = label(inside, np.ones((3, 3))); inside = part == np.bincount(part.ravel())[1:].argmax() + 1
    flat = ((p[..., :3] * a + 255 * (1 - a)) @ [.299, .587, .114] / 255) ** 1.1
    xs = np.flatnonzero(inside.any(0)); x0, x1 = xs[0], xs[-1]; shine = np.clip(1 - np.abs(np.arange(im.width) - (x0 + x1) / 2) / ((x1 - x0) * .14 + 1), 0, 1) * .28
    top = np.minimum(255, np.array(color) + 34.); body = top + (255 - top) * shine[None, :, None]; rgb = np.array(INK) + (body - np.array(INK)) * flat[..., None]
    return Image.fromarray(np.dstack([rgb, inside * 255]).clip(0, 255).astype("uint8"), "RGBA")

def paint(im, drawing, k):
    from PIL import ImageDraw
    p = np.asarray(im).astype(float).copy(); q = np.asarray(drawing).astype(float); a = q[..., 3] / 255; light = q[..., :3].mean(2) / 255 * a + 1 - a
    for color, both, shape in PARTS.get(k, []):
        for pts in [shape] + ([[(1400 - x, y) for x, y in shape]] if both else []):
            m = Image.new("L", im.size); ImageDraw.Draw(m).polygon(pts, fill=1); m = np.asarray(m) > 0; p[m, :3] = np.array(INK) + (np.array(color) - np.array(INK)) * light[m][:, None]
    if k in PARTS:                       # a firm edge, so that it holds its own when small
        solid = p[..., 3] > 0; p[solid & ~binary_erosion(solid, np.ones((3, 3)), iterations=6), :3] = INK
    return Image.fromarray(p.clip(0, 255).astype("uint8"), "RGBA")

def data(im):
    b = io.BytesIO(); im.save(b, "WEBP", quality=88, method=6); return "data:image/webp;base64," + base64.b64encode(b.getvalue()).decode()

async def shoot(src, tmp):
    from playwright.async_api import async_playwright
    os.makedirs(tmp, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(); g = await b.new_page(viewport={"width": 1400, "height": 1400})
        for k, (f, rotors, _, _, _, *view) in LIST.items():
            if not os.path.exists(f"{src}/{f}.svg"): continue
            t = open(f"{src}/{f}.svg").read(); await g.set_content("<style>body{margin:0;background:transparent}</style>" + t[t.index("<svg"):])
            await g.evaluate("""ids=>{const s=document.querySelector('svg'),b=s.viewBox.baseVal,v=b.width?{x:b.x,y:b.y,width:b.width,height:b.height}:{x:0,y:0,width:s.width.baseVal.value,height:s.height.baseVal.value},m=Math.max(v.width,v.height)*.35;s.setAttribute('viewBox',[v.x-m,v.y-m,v.width+2*m,v.height+2*m].join(' '));s.style.cssText='width:1400px;height:1400px;display:block';window.R=ids.map(i=>document.getElementById(i));window.show=(e,v)=>[e,...e.querySelectorAll('*')].forEach(q=>q.style.visibility=v)}""", rotors)
            async def take(name, js): await g.evaluate(js); await g.screenshot(path=f"{tmp}/{k}-{name}.png", omit_background=True)
            await take("body", (f"show(document.querySelector('svg'),'hidden');{json.dumps(view[0])}.forEach(i=>show(document.getElementById(i),'visible'));" if view else "") + "R.forEach(r=>show(r,'hidden'))")
            for i in range(len(rotors)): await take(f"rotor{i}", f"show(document.querySelector('svg'),'hidden');show(R[{i}],'visible')")
        for k, (view, hide, frame, hub, reach, left, blades, *_) in CLEAN.items():
            if not os.path.exists(f"{src}/{k}.svg"): continue
            if hub is None:                       # frame = the picture's bounding box, tail rotor and skids included
                await g.set_content(open(f"{src}/{k}.svg").read()); x, y, w, h, u = await g.evaluate("()=>{const r=document.getElementById('body').getBBox(),s=document.querySelector('svg').getCTM().a;return [r.x,r.y,r.width,r.height,1]}"); m = max(w, h); hub, reach = (-x / m, (OWN[k]['hub'] * 40 - y) / m), reach * 40 / m
            t = open(f"{src}/{k}.svg").read(); await g.set_content("<style>body{margin:0;background:transparent;overflow:hidden}</style>" + t[t.index("<svg"):])
            await g.evaluate("""([view,hide,frame,hub,left,wide])=>{const s=document.querySelector('svg'),$=i=>document.getElementById(i);s.style.cssText='width:1400px;height:1400px;display:block';s.setAttribute('preserveAspectRatio','xMidYMid');
              if(!s.viewBox.baseVal.width)s.setAttribute('viewBox',[0,0,1400,1400].join(' '));const c=s.getScreenCTM().inverse(),R=$(frame).getBoundingClientRect(),P=(x,y)=>new DOMPoint(x,y).matrixTransform(c),u=P(R.x,R.y),v=P(R.right,R.bottom),m=Math.max(v.x-u.x,v.y-u.y),x=u.x+hub[0]*m,y=u.y+hub[1]*m;
              s.setAttribute('viewBox',[x-wide/2*m,y-wide/2*m,wide*m,wide*m].join(' '));if(left)s.style.transform=`rotate(${90*left}deg)`;const set=(e,v)=>[e,...e.querySelectorAll('*')].forEach(q=>q.style.visibility=v);set(s,'hidden');set($(view),'visible');hide.forEach(i=>set($(i),'hidden'))}""", [view, hide, frame, hub, left, TWIN.get(k, (0, 1.5))[1]])
            await g.screenshot(path=f"{tmp}/{k}-body.png", omit_background=True)
            if not blades: continue
            heads, wide = TWIN.get(k, ([(0, 0)], 1.5)); L = reach * 1400 / wide
            blade = f"M{L*.04} {-L*.018}L{L*.14} {-L*.03}H{L}V{L*.03}H{L*.14}L{L*.04} {L*.018}Z"
            for n, (hx, hy) in enumerate(heads):
                await g.set_content("<style>body{margin:0;background:transparent}</style><svg width='1400' height='1400' viewBox='-700 -700 1400 1400' style='display:block'>" + f"<g transform='translate({hx*1400/wide} {hy*1400/wide})'>" + "".join(f"<path d='{blade}' transform='rotate({25 + 60 * n + 360 * i / blades})'/>" for i in range(blades)) + f"<circle r='{L*.05}'/></g></svg>"); await g.screenshot(path=f"{tmp}/{k}-rotor{n}.png", omit_background=True)
        await b.close()

def one(job):
    tmp, k = job; f, rotors, blades, color, metres, *_ = LIST[k] if k in LIST else ("", [], *CLEAN[k][6:9]); out = {}
    body = Image.open(f"{tmp}/{k}-body.png").convert("RGBA"); turn = [Image.open(q).convert("RGBA") for q in sorted(glob.glob(f"{tmp}/{k}-rotor*.png"))]
    x0, y0, x1, y1 = body.getbbox(); hubs = [circle(edge(r)) for r in turn]; cx, cy = (x0 + x1) / 2 if len(hubs) != 1 else hubs[0][0], (y0 + y1) / 2
    reach = max((y1 - y0) / 2, (x1 - x0) / 2 if not hubs else 0, *(abs(x - cx) + r for x, y, r in hubs), *(abs(y - cy) + r for x, y, r in hubs)); s = 42 / reach      # box units for one pixel of the picture
    def cut(im, x, y): h = 44 / s; return im.crop((round(x - h), round(y - h), round(x + h), round(y + h))).resize((BOX, BOX), Image.LANCZOS)
    def solid(im): a = filled(im, (255, 255, 255), False).getchannel("A"); return Image.merge("RGBA", [*(Image.new("L", im.size, c) for c in INK), a])
    out[k] = {"body": data(cut(paint(filled(body, color), body, k), cx, cy)), "blades": [data(cut(solid(r), x, y)) for r, (x, y, _) in zip(turn, hubs)], "hub": [[round((x - cx) * s, 1), round((y - cy) * s, 1), round(r * s, 1), blades, 1 if i == 0 else -1] for i, (x, y, r) in enumerate(hubs)], "metres": metres, "long": round((y1 - y0) * s, 1), "wide": round((x1 - x0) * s, 1)}
    print(k, {a: v for a, v in out[k].items() if a not in ("body", "blades")})
    return out

def build(tmp):
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(4) as pool: out = {k: v for part in pool.map(one, [(tmp, k) for k in [*LIST, *CLEAN] if os.path.exists(f"{tmp}/{k}-body.png")]) for k, v in part.items()}
    json.dump(out, open(HERE + "/helis.json", "w"), separators=(",", ":")); os.chmod(HERE + "/helis.json", 0o644); print(os.path.getsize(HERE + "/helis.json"))

if sys.argv[1] == "shoot": asyncio.run(shoot(sys.argv[2], sys.argv[3]))
else: build(sys.argv[2])
