// What we know about one real ship, read from photos and kept by IMO number (dossiers.json). A ship without a dossier is drawn as the usual ship of its kind. Tested by dossier.test.mjs.
const plain = s => (s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); let byNumber = new Map();
export const useDossiers = all => { byNumber = new Map(Object.entries(all).map(([imo, d]) => [d.mmsi, { imo, ...d }])); };
/* AIS sends no IMO number to us: the radio number and the name must both agree, radio numbers get passed on */
export const dossier = x => { const d = byNumber.get(x.mmsi); return d && plain(x.name) === plain(d.name) ? d : null; };
export const byImo = imo => { for (const d of byNumber.values()) if (d.imo === imo) return d; };
/* photos are taken years apart and ships get repainted: the newest one tells the colour */
export const newest = d => d.photos.reduce((a, b) => a && a.date >= b.date ? a : b, null);
