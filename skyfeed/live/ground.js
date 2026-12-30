// The ground under the traffic. "Calm" leaves what helps to place a ship or an aircraft: coast, rivers, runways, main roads, towns. The rest is noise close up.
const HIDE = /^(highway-name|highway-shield|road_shield|label_village$|label_other$|building$|railway|highway_path$|boundary_3$|airport$|tunnel_)/;
const fade = (...stops) => ['interpolate', ['linear'], ['zoom'], ...stops];
/* how a layer of the base map looks when calm: hide, paint, or the zoom where it ends */
export function calm(l) {
  const id = l.id; if (HIDE.test(id)) return { hide: true };
  if (id === 'highway_minor') return { paint: { 'line-opacity': fade(12.5, 0, 14.5, .45) } };
  if (id === 'highway_major_casing' || id === 'highway_motorway_casing' || id === 'highway_motorway_bridge_casing') return { paint: { 'line-opacity': .25 } };
  if (/^highway_/.test(id)) return { paint: { 'line-opacity': fade(9, .9, 13, .65) } };
  if (id === 'aeroway-runway') return { paint: { 'line-color': '#aeb8bd' } };
  if (id === 'aeroway-runway-casing') return { paint: { 'line-color': '#93a0a7' } };
  if (id === 'aeroway-taxiway') return { paint: { 'line-color': '#cdd2cf' } };
  if (id === 'landuse_residential') return { paint: { 'fill-opacity': fade(8, .8, 12, .35) } };
  if (id === 'landcover_wood' || id === 'park') return { paint: { 'fill-opacity': .5 } };
  if (id === 'water_name_point_label') return { to: 11.5 };      // seas and bays; close up these are ponds
  if (id === 'waterway_line_label') return { only: ['==', ['get', 'class'], 'river'], paint: { 'text-opacity': .75 } };      // not every canal
  if (id === 'waterway') return { paint: { 'line-opacity': .55 } };
  if (/^label_(town|city)/.test(id)) return { to: 13.5, paint: { 'text-opacity': fade(11, 1, 13, .7) } };
  return {};
}
export function useGround(map, layers, detailed) {
  for (const l of layers) {
    if (!map.getLayer(l.id)) continue; const c = calm(l), on = !detailed;
    map.setLayoutProperty(l.id, 'visibility', on && c.hide ? 'none' : l.layout?.visibility || 'visible');
    for (const [k, v] of Object.entries(c.paint || {})) map.setPaintProperty(l.id, k, on ? v : l.paint?.[k]);
    if (c.only) map.setFilter(l.id, on ? l.filter ? ['all', l.filter, c.only] : c.only : l.filter || null);
    if (c.to) map.setLayerZoomRange(l.id, l.minzoom || 0, on ? c.to : l.maxzoom || 24);
  }
}
