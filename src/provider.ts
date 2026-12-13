import { query, sample } from './query.ts'
import type { Extract } from './geo.ts'
export type Zone = typeof sample & { title: string; local?: boolean }
export const madrid: Zone = { ...sample, title: 'Salamanca, Madrid', local: true }
function cache(key: string, write?: Extract) {
  return new Promise<Extract | undefined>((resolve, reject) => {
    const db = indexedDB.open('barrio-racing', 1)
    db.onupgradeneeded = () => db.result.createObjectStore('zones')
    db.onerror = () => reject(db.error)
    db.onblocked = () => resolve(undefined)
    db.onsuccess = () => {
      const tx = db.result.transaction('zones', write ? 'readwrite' : 'readonly')
      const table = tx.objectStore('zones')
      const req = write ? table.put(write, key) : table.get(key)
      tx.oncomplete = () => {
        db.result.close()
        resolve(write || req.result)
      }
      tx.onabort = () => {
        db.result.close()
        reject(tx.error)
      }
    }
  })
}
// The regional mirror only carries European data. Confirm empty results worldwide.
const europe = 'https://ovp.dresel.systems/api/interpreter'
function mirrors({ lat, lon }: Zone) {
  const servers = [
    'https://overpass.private.coffee/api/interpreter',
    'https://maps.vk.com/osm/tools/overpass/api/interpreter',
  ]
  if (lat >= 35 && lat <= 72 && lon >= -25 && lon <= 32) servers.unshift(europe)
  return servers
}

export async function download(
  zone: Zone,
  progress: (msg: string) => void,
  signal: AbortSignal,
): Promise<Extract> {
  signal.throwIfAborted()
  if (zone.local) return (await fetch('./madrid.json', { signal })).json()
  const key = query(zone.lat, zone.lon, zone.r)
  const hit = await Promise.race([
    cache(key).catch(() => undefined),
    new Promise<undefined>((resolve) => setTimeout(resolve, 750)),
  ])
  signal.throwIfAborted()
  if (hit) return hit
  const servers = mirrors(zone)
  let empty = false
  for (const [i, host] of servers.entries()) {
    const seconds = i === servers.length - 1 ? 12 : 7
    let remaining = seconds
    const report = () =>
      progress(`Descargando calles y edificios · Servidor ${i + 1}/${servers.length} · ${remaining} s`)
    report()
    const timer = setInterval(() => {
      remaining = Math.max(0, remaining - 1)
      report()
    }, 1000)
    try {
      const res = await fetch(host + '?data=' + encodeURIComponent(key), {
        signal: AbortSignal.any([signal, AbortSignal.timeout(seconds * 1000)]),
      })
      if (!res.ok) continue
      const data: Extract = await res.json()
      signal.throwIfAborted()
      if (data.remark || !Array.isArray(data.elements)) continue
      if (!data.elements.length) {
        if (host === europe) continue
        empty = true
        break
      }
      void cache(key, data).catch(() => {})
      return data
    } catch {
      signal.throwIfAborted()
    } finally {
      clearInterval(timer)
    }
  }
  if (empty) throw Error('No hay datos en esta zona. Mueve el punto hacia una calle o amplía la zona.')
  throw Error(
    'No se han podido descargar las calles. Conservamos tu selección. Vuelve a intentarlo o usa la muestra de Madrid.',
  )
}
