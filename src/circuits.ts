import { dist, processData, type City, type Extract, type P } from './geo.ts'
import type { Zone } from './provider.ts'
import { RouteDraft, type RouteSnapshot } from './route.ts'

export type Design = {
  zone: Zone
  city: City
  data: Extract
  route: RouteDraft
  saved?: Circuit
}
export type Settings = { meters: number; seed: number; rounds: number; help: number }
export type Circuit = Settings & {
  id: string
  name: string
  key: string
  modified: number
  zone: Zone
  route: RouteSnapshot
  closed: boolean
  length: number
  preview: P[]
}

export function describe(design: Design, settings: Settings, name: string, copy: boolean): Circuit {
  name = name.trim().replace(/\s+/g, ' ')
  if (!name || name.length > 60) throw Error('Escribe un nombre de entre 1 y 60 caracteres.')
  const { route, zone } = design
  const result = route.result
  return {
    ...settings,
    zone,
    id: (!copy && design.saved?.id) || crypto.randomUUID(),
    name,
    key: name.toLowerCase(),
    modified: Date.now(),
    route: route.snapshot(),
    closed: route.closed,
    length: result?.length ?? route.edges.reduce((n, l) => n + dist(l.a, l.b), 0),
    preview: route.points,
  }
}

// Keep a private copy of each area's vectors. Listing circuits never reads the large extracts.
async function transaction<T>(
  mode: IDBTransactionMode,
  run: (routes: IDBObjectStore, maps: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('tbsr-circuits', 1)
    req.onupgradeneeded = () => {
      const routes = req.result.createObjectStore('routes', { keyPath: 'id' })
      routes.createIndex('names', 'key', { unique: true })
      req.result.createObjectStore('maps')
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(['routes', 'maps'], mode)
      const request = run(tx.objectStore('routes'), tx.objectStore('maps'))
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

export async function saveCircuit(record: Circuit, data: Extract) {
  await transaction('readwrite', (routes, maps) => {
    maps.put(data, record.id)
    return routes.put(record)
  })
}
export async function listCircuits() {
  const all: Circuit[] = await transaction('readonly', (routes) => routes.getAll())
  return all.sort((a, b) => b.modified - a.modified)
}
export async function openCircuit(id: string): Promise<Design> {
  let streetData: IDBRequest<Extract>
  const saved: Circuit = await transaction('readonly', (routes, maps) => {
    streetData = maps.get(id)
    return routes.get(id)
  })
  const data = streetData!.result
  if (!saved || !data) throw Error('El circuito ya no está disponible.')
  const { zone } = saved
  const city = processData(data, zone, zone.r)
  const route = RouteDraft.restore(city, saved.route)
  return { data, zone, city, route, saved }
}
export async function removeCircuit(id: string) {
  await transaction('readwrite', (routes, maps) => {
    maps.delete(id)
    return routes.delete(id)
  })
}
