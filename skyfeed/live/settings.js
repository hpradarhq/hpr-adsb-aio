// The settings of /live: values, the panel, and remembering them in this browser. Items marked `full` show only in the Full face.
const FIRST = { labels: true, high: false, vec: true, ahead: 2, tracks: true, back: 10, marks: true, lights: true, spots: true, grid: false, group: true, glide: true, fade: true, ghost: false, top: 50000,
  v: 2, aircol: 'real', paint: 'orange', shipcol: 'type', scale: true, rotors: true, ground: 'calm', size: 100, cut: 'live', tint: false, w: .9, join: 'round', shipzoom: 7.5, shipmax: 400, region: 'A', dir: 'nose', units: 'metric' };
const ITEMS = [
  ['Show', ['ground', 'Map', { calm: 'Calm', detail: 'Detailed' }], ['labels', 'Names'], ['high', 'Altitude under names'], ['vec', 'Speed lines'], ['ahead', 'Speed line length', 1, 15, 1, v => v + ' min'], ['tracks', 'Tracks'], ['back', 'Track length', 1, 30, 1, v => v + ' min'], ['marks', 'Buoys and lighthouses'], ['spots', 'Airports and seaports'],
    ['lights', 'Flashing buoy lights', 'full'], ['grid', 'Latitude and longitude grid', 'full'], ['group', 'Group crowded aircraft', 'full'], ['glide', 'Move between reports', 'full'], ['fade', 'Fade old positions', 'full'], ['ghost', 'Mark last reported position', 'full'], ['top', 'Highest aircraft shown', 1000, 50000, 1000, v => v.toLocaleString('en-GB') + ' ft', 'full'], ['shipzoom', 'Ships become icons at zoom', 5, 12, .5, v => v, 'full'], ['shipmax', 'Ship pictures at most, the rest dots', 100, 1500, 100, v => v, 'full']],
  ['Icons', ['aircol', 'Aircraft colour by', { real: 'Airline', plain: 'One', alt: 'Altitude', type: 'Type' }], ['paint', 'Aircraft without a known airline', { orange: 'Orange', blue: 'Blue', yellow: 'Yellow', green: 'Green' }], ['shipcol', 'Ship colour', { type: 'By type', plain: 'All blue' }], ['scale', 'True ship size up close'], ['size', 'Size', 60, 180, 10, v => v + '%'], ['rotors', 'Turning rotors'],
    ['cut', 'Style', { live: 'Filled', thin: 'Outline', solid: 'Solid' }, 'full'], ['tint', 'Light tint in outline style', 'full'], ['w', 'Line weight', .4, 2, .1, v => v.toFixed(1), 'full'], ['join', 'Corners', { round: 'Round', miter: 'Sharp' }, 'full'], ['dir', 'Aircraft point along', { nose: 'Nose', track: 'Track' }, 'full'], ['region', 'Buoy colours (IALA)', { A: 'Region A', B: 'Region B' }, 'full']],
  ['Units', ['units', 'Altitude and speed', { metric: 'Metric', air: 'Feet, knots' }]],
];
const KEY = 'hpr-live-set', fits = (k, v) => typeof v === typeof FIRST[k];
export const SET = { ...FIRST };
try { const old = JSON.parse(localStorage.getItem(KEY) || '{}'); if (old.v !== 2) { delete old.aircol; delete old.shipcol; delete old.v; }   // airline and ship colours are new: show them once
  for (const [k, v] of Object.entries(old)) if (k in FIRST && fits(k, v)) SET[k] = v; } catch { /* first values */ }
const el = (n, p = {}, ...c) => { const e = Object.assign(document.createElement(n), p); e.append(...c); return e; };
export function settings(box, full, held, apply, acts, closeWord, close) {
  const top = box.querySelector('.body')?.scrollTop || 0, body = el('div', { className: 'body' });
  const change = (k, v) => { SET[k] = v; try { localStorage.setItem(KEY, JSON.stringify(SET)); } catch { /* private window */ } apply(k); };
  for (const [name, ...items] of ITEMS) {
    body.append(el('h3', { textContent: name }));
    for (const [k, label, ...o] of items) {
      if (o.includes('full') && !full) continue;
      if (typeof SET[k] === 'boolean') body.append(el('label', { className: 'tick' }, el('span', { textContent: label }), el('input', { type: 'checkbox', id: 'set-' + k, checked: SET[k], onchange: e => change(k, e.target.checked) })));
      else if (typeof o[0] === 'object') {
        const seg = el('div', { className: 'seg', id: 'set-' + k, role: 'group', ariaLabel: label }); for (const [v, w] of Object.entries(o[0])) seg.append(el('button', { textContent: w, ariaPressed: SET[k] === v, onclick: e => { for (const b of seg.children) b.ariaPressed = b === e.target; change(k, v); } })); seg.childNodes.forEach((b, i) => b.dataset.v = Object.keys(o[0])[i]); body.append(el('div', { className: 'pick' }, el('span', { textContent: label }), seg));
      } else { const out = el('output', { textContent: o[3](SET[k]) }); body.append(el('label', { className: 'slide' }, el('span', { textContent: label }), out, el('input', { type: 'range', id: 'set-' + k, min: o[0], max: o[1], step: o[2], value: SET[k], oninput: e => { out.textContent = o[3](+e.target.value); change(k, +e.target.value); } }))); }
    }
  }
  if (full) body.append(el('h3', { textContent: 'Save and pause' }), el('div', { className: 'acts' }, el('button', { id: 'do-pause', textContent: held ? 'Resume' : 'Pause', onclick: acts.pause }), el('button', { id: 'do-picture', textContent: 'Save picture', onclick: acts.picture }), el('button', { id: 'do-data', textContent: 'Save data', onclick: acts.data })));
  body.append(el('button', { id: 'do-reset', textContent: 'Reset settings', onclick: () => { Object.assign(SET, FIRST); try { localStorage.removeItem(KEY); } catch { /* private window */ } settings(box, full, held, apply, acts, closeWord, close); apply(); } }));
  box.replaceChildren(el('h2', { textContent: 'Settings' }), el('button', { className: 'x', textContent: '×', ariaLabel: closeWord, onclick: close }), body); body.scrollTop = top;
}
