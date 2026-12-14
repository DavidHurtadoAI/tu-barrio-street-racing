import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { processData, generate, dist, blank, shift, dir } from '../src/geo.ts'
import { sample } from '../src/query.ts'
import { coupe, lateralGrip } from '../src/car.ts'
import { Race, starting, samplePath, bendGrade } from '../src/race.ts'
import { tick, step, spawn, Terrain } from '../src/physics.ts'
import { wrap } from '../src/geo.ts'
import { streetAssist } from '../src/assists.ts'
import { streetLabels } from '../src/streets.ts'

const city = processData(
  JSON.parse(readFileSync(new URL('../public/madrid.json', import.meta.url))),
  sample,
  sample.r,
)
const track = generate(city, 1250, 2)
const terrain = new Terrain(city, track)

test('La rotulación de los cruces sigue las calles y deja libre la parrilla', () => {
  const measure = (name) => 1 + name.length * 0.38
  const labels = streetLabels(city, track, measure)
  assert.deepEqual(labels, streetLabels(city, track, measure))
  assert.deepEqual(streetLabels(blank(), track, measure), [])
  assert.ok(labels.length > 100 && labels.some((l) => l.name === track.name))
  for (const label of labels) {
    assert.ok(label.name && Math.abs(label.angle) <= Math.PI / 2)
    assert.ok(dist(label, track.path[0]) > label.width / 2 + 4)
    assert.ok(terrain.nearby(label).some((l) => l.name === label.name))
    assert.ok(!labels.some((l) => l !== label && l.name === label.name && dist(l, label) < 26))
  }
})

test('Madrid es reproducible, cerrado y transitable', () => {
  assert.deepEqual(track, generate(city, 1250, 2))
  assert.notDeepEqual(track, generate(city, 1250, 3))
  assert.deepEqual(track.path[0], track.path.at(-1))
  assert.ok(Math.abs(track.length - 1250) < 100)
  assert.ok(track.path.every((p) => terrain.at(p) === 'asphalt'))
  assert.throws(() => generate(blank(), 1250, 2), /Sin circuito/)
})
test('Los controles rechazan saltos, marcha atrás y cruces lejanos', () => {
  const race = new Race(track)
  const pass = (p, lateral, sign) =>
    race.advance(shift(p, p.angle, -sign, lateral), shift(p, p.angle, sign, lateral), step)
  pass(race.gates[0], 0, 1)
  pass(race.goal, 0, -1)
  pass(race.goal, 20, 1)
  assert.equal(race.next, 1)
  for (let lap = 0; lap < 2; lap++) for (let i = 0; i < race.gates.length; i++) pass(race.goal, 0, 1)
  assert.equal(race.laps.length, 2)
})
test('Una vuelta completa en Madrid con volante y pedales, sin recolocar el coche', () => {
  const race = new Race(track),
    start = starting(track)
  const s = spawn(start, start.angle),
    path = samplePath(track.path, 1)
  let idx = 0
  for (let i = 0; i < 60 * 290 && !race.laps.length; i++) {
    const point = (k) => path[(idx + k) % path.length]
    if (dist(s, point(1)) < dist(s, point(0))) idx++
    const aim = point(5)
    const delta = wrap(dir(s, aim) - s.angle)
    const turn = Math.min(1, Math.max(-1, delta * 2.35))
    const target = Math.abs(wrap(point(17).angle - point(0).angle)) > 0.3 || Math.abs(delta) > 0.14 ? 5 : 12
    const prev = { ...s }
    tick(
      s,
      {
        turn,
        gas: Math.max(0, Math.min(1, (target - s.u) * 0.5)),
        brake: Math.max(0, Math.min(1, (s.u - target) * 0.5)),
        hand: false,
      },
      terrain,
    )
    race.advance(prev, s, step)
    assert.ok(dist(s, point(0)) < 9)
  }

  assert.equal(race.laps.length, 1)
  assert.ok(race.time > 90 && race.time < 200)
})
const zero = { x: 0, y: 0 }
const straight = { turn: 0, gas: 1, brake: 0, hand: false }
test('El marcador clasifica las curvas de horquilla a suave en ambos sentidos', () => {
  for (const sign of [-1, 1]) {
    const grades = [160, 120, 90, 60, 45, 37].map((deg) => bendGrade((sign * deg * Math.PI) / 180))
    assert.deepEqual(grades, [1, 2, 3, 4, 5, 6])
  }
})
test('Las notas de rally anticipan el cruce, cambian de lado y respetan la última vuelta', () => {
  const path = [
    zero,
    { x: 120, y: 0 },
    { x: 120, y: 40 },
    { x: 160, y: 40 },
    { x: 160, y: 120 },
    { x: 0, y: 120 },
    zero,
  ]
  const race = new Race({ path, length: 560 })
  const first = race.upcoming(zero)
  assert.ok(first.meters > 110 && first.meters <= 120)
  assert.equal(first.grade, 3)
  assert.equal(first.turn, 1)
  assert.equal(race.upcoming({ x: 0, y: 50 }), undefined)
  race.next = 6
  const approach = { x: first.meters - 5, y: 0 }
  assert.equal(race.upcoming(approach).now, false)
  assert.equal(race.upcoming(approach, true).now, true)
  const second = race.upcoming({ x: 120, y: 3 })
  assert.equal(second.turn, -1)
  assert.ok(second.meters > 30 && second.meters < 40)
  race.next = 0
  const end = { x: 0, y: 10 }
  assert.equal(race.upcoming(end), undefined)
  assert.deepEqual(race.upcoming(end, false, true), { ...first, meters: first.meters + 10 })
})
test('Accesible completa Madrid con gas a fondo y una pulsación por giro', () => {
  for (const reaction of [0, 8, 16]) {
    const race = new Race(track)
    const start = starting(track)
    const s = spawn(start, start.angle)
    let press = -1,
      index = 0,
      duration = 0,
      turn = 0
    for (let frame = 0; frame < 7200 && !race.laps.length; frame++) {
      const bend = race.bends[index]
      // The HUD keeps a prompt visible for multiple frames. Respond once per bend.
      if (bend && press < 0 && race.progress(s) >= bend.distance - bend.cue) {
        const note = race.upcoming(s, true)
        assert.equal(note.turn, bend.turn)
        assert.equal(note.now, true)
        press = frame + reaction
        // Hold the steering for about 0.6 s through a 90° turn at 14 m/s.
        duration = Math.round(bend.angle * 21 + 3)
        turn = bend.turn
      }
      const input = { ...straight, turn: press >= 0 && frame >= press && frame < press + duration ? turn : 0 }
      if (press >= 0 && frame >= press + duration) {
        press = -1
        index++
      }
      const prev = { ...s }
      const controls = streetAssist(s, input, race)
      if (input.turn) assert.equal(controls.turn, input.turn)
      tick(s, controls, terrain, 1)
      race.advance(prev, s, step)
    }
    assert.equal(race.laps.length, 1)
    assert.equal(index, race.bends.length)
  }
})
test('Accesible conserva velocidad hasta el cruce y devuelve los pedales al avisar del giro', () => {
  const race = new Race(track)
  const start = starting(track)
  const s = spawn(start, start.angle)
  const bend = race.bends[0]
  assert.ok(Math.abs(bend.angle - Math.PI / 2) < 0.1)
  let slowed = false
  for (let frame = 0; frame < 600; frame++) {
    const controls = streetAssist(s, straight, race)
    assert.ok(controls.brake <= 0.65)
    if (controls.brake > 0) slowed = true
    if (race.progress(s) >= bend.distance - bend.cue) {
      assert.ok(slowed && s.u * 3.6 > 45 && s.u * 3.6 < 56)
      assert.equal(controls.brake, 0)
      assert.equal(controls.gas, 1)
      return
    }
    const prev = { ...s }
    tick(s, controls, terrain, 1)
    race.advance(prev, s, step)
  }
  assert.fail('No se alcanzó el primer cruce')
})
test('La asistencia respeta el freno de mano y la dirección del jugador', () => {
  const race = new Race(track),
    start = starting(track)
  const s = spawn(start, start.angle)
  s.u = 30
  const manual = { ...straight, hand: true, turn: -1 }
  assert.deepEqual(streetAssist(s, manual, race), manual)
  const braking = { ...straight, gas: 0, brake: 1, turn: -1 }
  assert.deepEqual(streetAssist(s, braking, race), braking)
  const controls = streetAssist(s, { ...straight, turn: -1 }, race)
  assert.equal(controls.turn, -1)
  assert.ok(controls.brake > 0)
})
test('Aceleración, velocidad punta y distancia de frenada', () => {
  const s = spawn(zero, 0)
  let t = 0
  while (s.u * 3.6 < 100 && t < 900) {
    tick(s, straight, 'asphalt')
    t++
  }
  assert.ok(t / 60 > 2.5 && t / 60 < 3)
  const fast = { ...s },
    from = s.x
  for (let i = 0; i < 600 && s.u > 0.3; i++) tick(s, { ...straight, gas: 0, brake: 1 }, 'asphalt')
  assert.ok(s.x - from > 33 && s.x - from < 50)
  for (let i = 0; i < 60 * 90; i++) tick(fast, straight, 'asphalt')
  assert.ok(fast.u > 50 && fast.u < 80)
})
test('El paso de simulación produce el mismo resultado a 30, 60 y 144 FPS', () => {
  function run(hz) {
    let acc = 0
    const s = spawn(zero, 0)
    for (let i = 0; i < hz * 4; i++) {
      acc += 1 / hz
      while (acc + 1e-10 >= step) {
        tick(s, { ...straight, turn: 0.3 }, 'asphalt')
        acc -= step
      }
    }
    return s
  }
  assert.deepEqual(run(30), run(60))
  assert.deepEqual(run(144), run(60))
})
test('La hierba y la grava reducen la aceleración y la adherencia', () => {
  const speed = (surface) => {
    const s = spawn(zero, 0)
    for (let i = 0; i < 200; i++) tick(s, straight, surface)
    return s.u
  }
  assert.ok(speed('grass') < speed('gravel') && speed('gravel') < speed('asphalt'))
})
test('Estabilidad en reposo y en giro a baja velocidad', () => {
  const s = spawn(zero, 0)
  for (let i = 0; i < 300; i++) tick(s, { ...straight, gas: 0, turn: 1 }, 'asphalt')
  assert.equal(s.u, 0)
  assert.equal(s.angle, 0)
  for (let i = 0; i < 600; i++) tick(s, { ...straight, gas: s.u < 4 ? 0.045 : 0, turn: 1 }, 'asphalt')
  assert.ok(s.u > 2 && s.u < 4)
  const radius = (coupe.front + coupe.rear) / Math.tan(coupe.steer)
  assert.ok(Math.abs(s.u / s.yaw - radius) < 0.2)
})
for (const [mode, assist] of [
  ['Sport', 0.35],
  ['Accesible', 1],
]) {
  test(mode + ' reparte el agarre entre frenada y giro dentro del límite de cada eje', () => {
    const s = spawn(zero, 0)
    s.u = 16
    for (let frame = 0; frame < 90; frame++) {
      const prev = { ...s }
      tick(s, { ...straight, turn: 1, hand: frame >= 15 && frame < 70 }, 'asphalt', assist)
      const lateralMu = 1.22 * lateralGrip(Math.abs(prev.u), s.handPressure, prev.rearSlip)
      assert.ok(Math.abs(s.fy) <= lateralMu * s.load)
      assert.ok(Math.abs(s.ry) <= lateralMu * (coupe.mass * 9.81 - s.load))
      if (frame === 45) {
        assert.ok(s.load > (coupe.mass * 9.81 * coupe.rear) / (coupe.front + coupe.rear) && s.ax < 0)
        assert.ok(s.rearSlip > prev.rearSlip)
      }
    }
  })
}
test('Una pared detiene el vehículo a alta velocidad', () => {
  const city = blank()
  city.walls.push({
    pts: [
      { x: 10, y: -25 },
      { x: 10, y: 25 },
      { x: 20, y: 25 },
      { x: 20, y: -25 },
    ],
    tags: {},
    id: 1,
  })
  const s = spawn(zero, 0),
    map = new Terrain(city)
  s.u = 65
  for (let i = 0; i < 30; i++) tick(s, { ...straight, gas: 0 }, map)
  assert.ok(s.x < 9 && Math.abs(s.u) < 8)
})
