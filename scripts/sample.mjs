import { query, endpoint, sample } from '../src/query.ts'
import { writeFile, mkdir } from 'node:fs/promises'
const { lat, lon, r } = sample
const res = await fetch(endpoint + '?data=' + encodeURIComponent(query(lat, lon, r)), {
  headers: { 'User-Agent': 'TuBarrioStreetRacing/0.1 (Madrid development extract)' },
  signal: AbortSignal.timeout(85000),
})
if (!res.ok) throw Error('HTTP ' + res.status)
const data = await res.json()
if (data.remark || !data.elements.length) throw Error(data.remark ?? 'Sin datos')
await mkdir('public', { recursive: true })
await writeFile('public/madrid.json', JSON.stringify(data))
console.log(data.osm3s, data.elements.length)
