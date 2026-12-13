export function query(lat: number, lon: number, r: number) {
  const dy = r / 111195,
    dx = dy / Math.cos((lat * Math.PI) / 180)
  const box = [lat - dy, lon - dx, lat + dy, lon + dx].map((v) => v.toFixed(6)).join(',')
  const filters = [
    'way[highway]',
    'way[building]',
    'way[leisure~"^(park|garden|pitch)$"]',
    'way[landuse~"^(grass|forest|meadow)$"]',
    'way[natural~"^(wood|water|grassland)$"]',
    'node[natural=tree]',
    'node[highway=crossing]',
  ]
  return '[out:json][timeout:25];(' + filters.map((f) => f + '(' + box + ');').join('') + ');out geom;'
}
export const endpoint = 'https://overpass-api.de/api/interpreter'
export const sample = { lat: 40.428, lon: -3.679, r: 535 }
