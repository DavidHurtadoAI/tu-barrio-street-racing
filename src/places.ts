export type Place = { lat: number; lon: number; title: string; detail: string }
type Feature = {
  geometry?: { coordinates?: number[] }
  properties?: Record<string, string>
}

const recent = new Map<string, Place[]>()

export async function searchPlaces(text: string, signal: AbortSignal): Promise<Place[]> {
  const q = text.trim().replace(/\s+/g, ' ')
  const key = q.toLowerCase()
  signal.throwIfAborted()
  const cached = recent.get(key)
  if (cached) return cached
  const params = new URLSearchParams({ q, limit: '10' })
  const res = await fetch('https://photon.komoot.io/api/?' + params, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
  })
  if (!res.ok) throw Error('Búsqueda no disponible')
  const { features }: { features: Feature[] } = await res.json()
  const results: Place[] = []
  for (const feature of features) {
    const [lon, lat] = feature.geometry?.coordinates ?? []
    const p = feature.properties
    if (!p || !Number.isFinite(lat) || Math.abs(lat) > 85 || !Number.isFinite(lon) || Math.abs(lon) > 180)
      continue
    const title = [p.name || p.street, p.housenumber].filter(Boolean).join(' ')
    if (!title) continue
    const parts = [
      p.name && p.name !== p.street ? p.street : '',
      p.district,
      p.city || p.county,
      p.state,
      p.country,
    ]
    const detail = [...new Set(parts.filter((s) => s && s !== title))].join(', ')
    if (!results.some((r) => r.title === title && r.detail === detail))
      results.push({ lat, lon, title, detail })
    if (results.length === 5) break
  }
  if (recent.size >= 30) recent.delete(recent.keys().next().value!)
  recent.set(key, results)
  return results
}
