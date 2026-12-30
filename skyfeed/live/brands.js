/* Whose is it: the country's flag, the airline's or shipping line's logo, and a small side view in the airline's colours. */
let nations = { hex: [], mid: {} }, views = {}, logos = new Map();
export const useBrands = (f, v, l) => { nations = f || nations; views = v || views; logos = new Map((l || []).map(f => [f.replace(/\.\w+$/, ''), f])); };
export function countryOf(x) {
  if (x.kind === 'air') { const h = parseInt(x.hex, 16); if (!(h >= 0)) return ''; let best = null; for (const r of nations.hex) if (h >= r[0] && h <= r[1] && (!best || r[1] - r[0] < best[1] - best[0])) best = r; return best?.[2] || ''; }   // the narrowest range wins: Bermuda lies inside the British one
  if (x.kind === 'sea') { const m = String(x.mmsi || '').padStart(9, '0'), d = /^(?:111|97\d|98|99|00|0|8)?(\d{3})/; return /^[2-7]/.test(m) ? nations.mid[m.slice(0, 3)] || '' : nations.mid[d.exec(m)?.[1]] || ''; }
  return x.cc && /^[A-Z]{2}$/.test(x.cc) ? x.cc : '';
}
/* the shipping line, from the owner in the ship register or else from how the ship is named */
const LINES = [['maersk', /MAERSK/, /^MAERSK |^(\w+ )?MAERSK$/], ['msccruises', /MSC CRUISES/, null], ['msc', /^MSC |MEDITERRANEAN SHIPPING/, /^MSC /], ['cma', /CMA CGM/, /^(CMA CGM|APL) /], ['cosco', /^COSCO/, /^COSCO /], ['oocl', /^OOCL|ORIENT OVERSEAS/, /^OOCL /], ['hapag', /HAPAG/, null], ['one', /OCEAN NETWORK EXPRESS/, /^ONE [A-Z]/], ['evergreen', /EVERGREEN/, /^EVER [A-Z]/], ['yangming', /YANG ?MING/, /^YM /], ['hmm', /^HMM|HYUNDAI MERCHANT/, /^HMM /], ['zim', /^ZIM /, /^ZIM /], ['wanhai', /WAN HAI/, /^WAN HAI /],
  ['pil', /PACIFIC INTERNATIONAL LINES/, /^KOTA [A-Z]/], ['mol', /MITSUI ?O\.?S\.?K|^MOL /, /^MOL /], ['nyk', /^NYK|NIPPON YUSEN/, /^NYK /], ['kline', /KAWASAKI KISEN|^K LINE/, null], ['stolt', /STOLT/, /^STOLT /], ['grimaldi', /GRIMALDI/, /^GRANDE /], ['seaspan', /SEASPAN/, /^SEASPAN /], ['misc', /MALAYSIA INTERNATIONAL SHIPPING|^MISC /, null], ['hyundaiglovis', /GLOVIS/, /^GLOVIS /], ['bw', /^BW /, /^BW /], ['vimc', /VIETNAM (MARITIME|OCEAN)|VINALINES|VIMC/, /^VIMC /], ['svitzer', /SVITZER/, /^SVITZER /],
  ['costa', /COSTA CRO/, /^COSTA [A-Z]/], ['carnival', /^CARNIVAL/, /^CARNIVAL /], ['norwegian', /NORWEGIAN CRUISE/, /^NORWEGIAN /], ['princess', /PRINCESS CRUISE/, / PRINCESS$/], ['royal', /ROYAL CARIBBEAN/, / OF THE SEAS$/], ['stena', /^STENA/, /^STENA /], ['dfds', /^DFDS/, null], ['matson', /^MATSON/, null], ['cunard', /CUNARD/, /^QUEEN (MARY 2|ELIZABETH|VICTORIA|ANNE)$/], ['tui', /TUI CRUISES/, /^MEIN SCHIFF/], ['wallenius', /WALLENIUS/, null]];
const BIG = { cruise: ['norwegian', 'princess', 'royal', 'costa', 'carnival', 'cunard', 'tui'] };
export function lineOf(x, kind) {
  const owner = (x.book?.[6] || '').toUpperCase(), name = (x.name || '').toUpperCase(), hit = owner && LINES.find(l => l[1].test(owner)); if (hit) return hit[0];
  const by = LINES.find(l => l[2]?.test(name)); return by && (BIG.cruise.includes(by[0]) ? kind === 'cruise' : /container|bulk|tanker|general|gas|tug/.test(kind)) ? by[0] : '';      // a yacht may be called anything
}
const PARENT = { SHT: 'BAW', CFE: 'BAW', EJU: 'EZY', EZS: 'EZY' };
export const logoOf = k => { const f = k && (logos.get(k) || logos.get(PARENT[k])); return f ? 'brands/' + f : ''; };
export const sideOf = (k, type) => { const v = views[k]; return !v ? '' : v.includes(type) && type ? `sideviews/${k}-${type}.webp` : v.includes('') ? `sideviews/${k}.webp` : ''; };
