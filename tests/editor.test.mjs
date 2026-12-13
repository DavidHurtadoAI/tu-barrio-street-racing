import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { blank, dist, generate, processData, dir } from '../src/geo.ts'
import { RouteDraft } from '../src/route.ts'
import { describe } from '../src/circuits.ts'
import { Race, starting, samplePath } from '../src/race.ts'
import { Terrain } from '../src/physics.ts'
import { sample } from '../src/query.ts'

// Two complete blocks and a cul-de-sac. Node 7 splits the eastbound street.
function blocks() {
  const city = blank()
  const pts = [
    [0, 0],
    [100, 0],
    [200, 0],
    [0, 100],
    [100, 100],
    [200, 100],
    [100, -50],
    [70, 0],
  ].map(([x, y]) => ({ x, y }))
  for (const [a, b] of [
    [0, 7],
    [7, 1],
    [1, 2],
    [0, 3],
    [1, 4],
    [2, 5],
    [3, 4],
    [4, 5],
    [1, 6],
  ]) {
    for (const [from, to] of [
      [a, b],
      [b, a],
    ]) {
      if (!city.graph.has(from)) city.graph.set(from, new Map())
      const line = {
        a: pts[from],
        b: pts[to],
        w: 8,
        name: pts[from].y === 0 && pts[to].y === 0 ? 'Principal' : 'Otra',
        kind: 'asphalt',
      }
      city.graph.get(from).set(to, line)
      if (from === a) city.roads.push(line)
    }
  }
  return city
}
const choose = (draft, to) => {
  const index = draft.options.findIndex((o) => o.legs[0].to === to)
  assert.notEqual(index, -1)
  draft.choose(index)
}
test('Un borrador recupera la salida, los cruces y el cierre en un grafo reconstruido', () => {
  const d = new RouteDraft(blocks())
  assert.throws(() => d.snapshot(), /salida/)
  d.begin({ x: 40, y: 1 }, 5)
  const restore = (draft) => RouteDraft.restore(blocks(), JSON.parse(JSON.stringify(draft.snapshot())))
  assert.deepEqual(restore(d).options, d.options)
  choose(d, 7)
  const saved = restore(d)
  assert.deepEqual(saved.options, d.options)
  assert.deepEqual(saved.closing, d.closing)
  choose(saved, 2)
  const beforeClose = saved.snapshot()
  saved.close()
  const loop = restore(saved)
  assert.deepEqual(loop.result, saved.result)
  loop.undo()
  assert.deepEqual(loop.snapshot(), beforeClose)
  loop.undo()
  assert.deepEqual(loop.snapshot(), d.snapshot())
  loop.close()
  assert.notEqual(loop.result.length, saved.result.length)
  assert.throws(() => RouteDraft.restore(blank(), saved.snapshot()), /reconstruir/)
})

test('Guardar con nombre conserva los ajustes y una copia tiene identidad propia', () => {
  const route = new RouteDraft(blocks())
  const design = { route, zone: { ...sample, title: 'Prueba' } }
  const settings = { meters: 1250, seed: 1, rounds: 3, help: 1 }
  route.begin({ x: 40, y: 0 }, 5)
  assert.throws(() => describe(design, settings, '  ', false), /nombre/)
  const record = describe(design, settings, '  Mi  circuito ', false)
  assert.equal(record.name, 'Mi circuito')
  assert.equal(record.closed, false)
  assert.equal(record.rounds, 3)
  design.saved = record
  choose(route, 0)
  route.close()
  const update = describe(design, settings, 'Vuelta', false)
  assert.equal(update.id, record.id)
  assert.equal(update.closed, true)
  assert.equal(update.length, route.result.length)
  assert.notEqual(describe(design, settings, 'Otra vuelta', true).id, record.id)
  assert.deepEqual(record.route.steps, [])
  assert.deepEqual(RouteDraft.restore(blocks(), update.route).result, route.result)
})

test('La salida encaja en la calle, omite nodos intermedios y descarta calles sin vuelta', () => {
  const city = blocks(),
    before = structuredClone(city.graph),
    d = new RouteDraft(city)
  assert.equal(d.begin({ x: 50, y: 50 }, 10), false)
  assert.equal(d.begin({ x: 100, y: -30 }, 8), false)
  assert.ok(d.begin({ x: 40, y: 3 }, 10))
  assert.deepEqual(d.start, { x: 40, y: 0 })
  assert.equal(d.options.length, 2)
  d.close()
  assert.equal(d.result, undefined)
  choose(d, 7)
  assert.equal(d.edges.at(-1).to, 1)
  assert.deepEqual(d.options.map((o) => o.legs[0].to).sort(), [2, 4])
  assert.equal(d.result, undefined)
  d.close()
  assert.ok(d.closed)
  assert.equal(d.result.turns, 4)
  assert.ok(d.result.length < 400 && d.result.length > 380)
  assert.equal(d.result.name, 'Principal')
  assert.deepEqual(d.result.path[0], d.start)
  assert.deepEqual(d.result.path.at(-1), d.start)
  assert.ok(Math.abs(starting(d.result).angle) < 1e-10)
  d.undo()
  assert.equal(d.closed, false)
  assert.equal(d.edges.at(-1).to, 1)
  choose(d, 2)
  d.close()
  assert.ok(d.result.length > 550)
  d.clear()
  assert.equal(d.start, undefined)
  assert.deepEqual(city.graph, before)
})

test('La vuelta manual conserva el sentido elegido, pasa por todos los controles y permite otra vuelta', () => {
  const d = new RouteDraft(blocks())
  d.begin({ x: 40, y: 0 }, 8)
  choose(d, 0)
  assert.equal(d.edges.at(-1).to, 4)
  choose(d, 1)
  choose(d, 7)
  const course = d.result
  assert.ok(course && Math.abs(dir(course.path[0], course.path[1])) > 3)
  const race = new Race(course)
  const points = samplePath(course.path, 0.5)
  for (let n = 1; n <= 2; n++) {
    for (let i = 0; i < points.length; i++) race.advance(points[i], points[(i + 1) % points.length], 1 / 60)
    assert.equal(race.laps.length, n)
  }
  d.undo()
  assert.equal(d.closed, false)
  d.undo()
  d.undo()
  d.undo()
  assert.equal(d.start, undefined)
})

test('En Madrid los dos sentidos permiten cerrar y los controles quedan sobre las calles', () => {
  const data = JSON.parse(readFileSync(new URL('../public/madrid.json', import.meta.url)))
  const city = processData(data, sample, sample.r)
  const auto = generate(city, 1250, 2)
  for (const i of [0, 1]) {
    const d = new RouteDraft(city)
    assert.ok(d.begin(auto.path[0], 10))
    d.choose(i)
    assert.ok(d.options.length > 1)
    d.choose(0)
    d.close()
    const track = d.result
    assert.ok(track && dist(track.path[0], auto.path[0]) < 0.01)
    const terrain = new Terrain(city, track)
    assert.ok(new Race(track).gates.every((p) => terrain.at(p) === 'asphalt'))
    assert.equal(new Set(d.edges.map((l) => l.to)).size, d.edges.length)
  }
  assert.deepEqual(generate(city, 1250, 2), auto)
})
