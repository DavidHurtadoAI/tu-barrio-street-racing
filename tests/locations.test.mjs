import test from 'node:test'
import assert from 'node:assert/strict'
import { download } from '../src/provider.ts'
import { searchPlaces } from '../src/places.ts'

const zone = { lat: 40.405349, lon: -3.876466, r: 460, title: 'Boadilla del Monte' }
const extract = { elements: [{ type: 'way', id: 1 }] }
const noop = () => {}

test('Boadilla cambia de servidor ante un plazo agotado y un error de Overpass en HTML', async (t) => {
  const messages = []
  const hosts = new Set()
  t.mock.method(globalThis, 'fetch', async (url, { signal }) => {
    hosts.add(new URL(url).hostname)
    assert.ok(signal instanceof AbortSignal)
    if (hosts.size === 1) throw new DOMException('timeout', 'TimeoutError')
    if (hosts.size === 2) return new Response('<html>Error</html>')
    return Response.json(extract)
  })
  const result = await download(zone, (s) => messages.push(s), new AbortController().signal)
  assert.deepEqual(result, extract)
  assert.equal(hosts.size, 3)
  assert.match(messages[0], /1\/3 · 7 s/)
  assert.match(messages[2], /3\/3 · 12 s/)
})

test('cancelar interrumpe la petición en curso y evita los reintentos', async (t) => {
  const controller = new AbortController()
  const fetch = t.mock.method(globalThis, 'fetch', async (_, { signal }) => {
    controller.abort()
    signal.throwIfAborted()
    return Response.json(extract)
  })
  await assert.rejects(download(zone, noop, controller.signal), { name: 'AbortError' })
  assert.equal(fetch.mock.callCount(), 1)
})

test('la falta de cobertura regional se comprueba en un servidor mundial', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json(extract))
  fetch.mock.mockImplementationOnce(async () => Response.json({ elements: [] }))
  assert.deepEqual(await download(zone, noop, new AbortController().signal), extract)
  assert.equal(fetch.mock.callCount(), 2)
})

test('fuera de Europa se prueban servidores mundiales y se descartan respuestas parciales', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ ...extract, remark: 'timeout' }),
  )
  await assert.rejects(
    download({ ...zone, lat: -34, lon: -58 }, noop, new AbortController().signal),
    /descargar/,
  )
  assert.equal(fetch.mock.callCount(), 2)
  for (const {
    arguments: [url],
  } of fetch.mock.calls)
    assert.doesNotMatch(url, /dresel/)
})

test('la búsqueda codifica la consulta, distingue municipios y reutiliza resultados sin duplicados', async (t) => {
  const street = {
    properties: { name: 'Gran Vía', city: 'Madrid' },
    geometry: { coordinates: [-3.7, 40.42] },
  }
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      features: [
        street,
        street,
        { properties: { name: 'Gran Vía', city: 'Otra ciudad' }, geometry: { coordinates: [0, 0] } },
        { properties: {} },
      ],
    }),
  )
  const signal = new AbortController().signal
  const results = await searchPlaces(' Gran   Vía, Madrid ', signal)
  assert.equal(new URL(fetch.mock.calls[0].arguments[0]).searchParams.get('q'), 'Gran Vía, Madrid')
  assert.equal(results.length, 2)
  assert.deepEqual(results[0], { title: 'Gran Vía', detail: 'Madrid', lat: 40.42, lon: -3.7 })
  assert.deepEqual(await searchPlaces('gran vía, madrid', signal), results)
  assert.equal(fetch.mock.callCount(), 1)
})
