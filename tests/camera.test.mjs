import test from 'node:test'
import assert from 'node:assert/strict'
import { DrivingFollow, DrivingZoom } from '../src/camera.ts'
import { dist, mix, shift } from '../src/geo.ts'
import { spawn, step, tick } from '../src/physics.ts'
import { Suspension } from '../src/suspension.ts'

test('El seguimiento suave reduce el barrido al girar y al derrapar a 90 km/h', () => {
  function sweep(response, hand) {
    const camera = new DrivingFollow()
    camera.response = response
    const car = spawn({ x: 0, y: 0 }, 0)
    car.u = 25
    car.gas = 1
    let maxPan = 0
    let last
    for (let i = -120; i < 90; i++) {
      if (i < 0) car.x += car.u * step
      else tick(car, { turn: i < 36 ? 1 : 0, gas: 1, brake: 0, hand: hand && i < 36 }, 'asphalt')
      const target = camera.target(car, 50, step, i === -120)
      const offset = { x: target.x - car.x, y: target.y - car.y }
      if (i >= 0) maxPan = Math.max(maxPan, dist(offset, last) / step)
      last = offset
    }
    return maxPan
  }
  for (const hand of [false, true]) {
    const smooth = sweep(0, hand)
    const normal = sweep(new DrivingFollow().response, hand)
    const quick = sweep(100, hand)
    assert.ok(smooth < normal && normal < quick * 0.5)
  }
})

test('El 100 % conserva el encuadre anterior, incluso en derrape', () => {
  const camera = new DrivingFollow()
  camera.response = 100
  const car = { x: 0, y: 0, u: 20, v: -5, angle: Math.PI - 0.1 }
  let expected
  for (let i = 0; i < 60; i++) {
    car.angle += 0.03
    Object.assign(car, shift(car, car.angle, car.u * step, car.v * step))
    const look = shift(car, car.angle, car.u * 0.58, car.v * 0.58 * 0.6)
    expected = i ? mix(expected, look, 1 - Math.exp(-8 * step)) : look
    assert.ok(dist(camera.target(car, 50, step, i === 0), expected) < 1e-8)
  }
})

test('Cambiar el ajuste en pausa mantiene el encuadre y recolocar reinicia el seguimiento', () => {
  const camera = new DrivingFollow()
  const car = { x: 40, y: 100, angle: 0, u: 25, v: 0 }
  const before = camera.target(car, 50, step, true)
  camera.response = 100
  assert.deepEqual(camera.target(car, 50, 0), before)
  assert.ok(dist(camera.target(car, 50, step), before) < 1)
  car.angle = Math.PI
  for (let i = 0; i < 60; i++) {
    car.x -= car.u * step
    assert.ok(dist(camera.target(car, 14, step), car) <= 14 * 0.32 + 1e-8)
  }
  car.x = -100
  car.u = 0
  assert.deepEqual(camera.target(car, 50, step, true), { x: -100, y: 100 })
  assert.equal(camera.response, 100)
})

test('La respuesta a un cambio de dirección es la misma a 30, 60 y 144 FPS', () => {
  function run(fps) {
    const camera = new DrivingFollow()
    const car = { x: 0, y: 0, angle: 0, u: 20, v: 0 }
    let target = camera.target(car, 50, 0, true)
    car.angle = Math.PI / 2
    for (let i = 0; i < fps / 2; i++) target = camera.target(car, 50, 1 / fps)
    return target
  }
  assert.ok(dist(run(30), run(60)) < 1e-8)
  assert.ok(dist(run(144), run(60)) < 1e-8)
})

test('La suspensión limita el balanceo y suaviza el contravolante sin rebote', () => {
  const suspension = new Suspension()
  const first = suspension.update(25, 120, 1 / 60)
  assert.ok(first.roll < 0 && first.roll > -0.005 && first.pitch > 0)
  const settled = suspension.update(25, 120, 0.5)
  assert.ok(settled.roll < -0.08 && settled.roll > -0.086 && settled.pitch < 0.041)
  const reversed = suspension.update(-25, -120, 1 / 60)
  assert.ok(reversed.roll < -0.07 && reversed.pitch > 0)
  suspension.update(-25, -120, 0.5)
  let last = 0.086
  for (let i = 0; i < 30; i++) {
    const { roll } = suspension.update(0, 0, 1 / 60)
    assert.ok(roll > 0 && roll < last)
    last = roll
  }
  assert.ok(last < 0.001)
})

test('El balanceo a igual tiempo es independiente de los FPS', () => {
  const reference = new Suspension().update(8, 36, 1 / 6)
  for (const fps of [30, 60, 144]) {
    const suspension = new Suspension()
    let frame
    for (let i = 0; i < fps / 6; i++) frame = suspension.update(8, 36, 1 / fps)
    assert.ok(Math.abs(frame.roll - reference.roll) < 1e-8)
    assert.ok(Math.abs(frame.pitch - reference.pitch) < 1e-8)
  }
})

test('La rueda y el panel táctil comparten los niveles y límites del zoom manual', () => {
  const zoom = new DrivingZoom()
  zoom.wheel(-100, 0, 0)
  assert.equal(zoom.level, 1)
  zoom.wheel(3, 1, 80)
  assert.equal(zoom.level, 0)
  zoom.wheel(-30, 0, 100)
  zoom.wheel(-30, 0, 350)
  assert.equal(zoom.level, 0)
  zoom.wheel(-30, 0, 360)
  assert.equal(zoom.level, 1)
  for (let i = 0; i < 10; i++) zoom.wheel(-1, 2, 400 + i)
  assert.equal(zoom.canZoomIn, false)
  for (let i = 0; i < 20; i++) zoom.wheel(120, 0, 500 + i)
  assert.equal(zoom.canZoomOut, false)
})

test('La cámara se aleja suavemente al ganar velocidad y se acerca al frenar', () => {
  const zoom = new DrivingZoom()
  const rest = zoom.height(0, 0, 0, true)
  const first = zoom.height(30, 0, 1 / 60)
  const fast = zoom.height(30, 0, 3)
  // The first frame covers less than 5% of the transition, even on a speed jump.
  assert.ok(first > rest && first - rest < (fast - rest) * 0.05)
  assert.ok(fast > rest * 1.31 && fast < rest * 1.36)
  const braking = zoom.height(30, 1, 1 / 60)
  assert.ok(braking < fast && braking > fast * 0.99)
  const middle = zoom.height(60 / 3.6, 0, 3)
  assert.ok(middle > rest * 1.22 && middle < rest * 1.25)
  const slowing = zoom.height(60 / 3.6, 1, 1)
  assert.ok(middle - slowing > 0.06 * rest && slowing > rest)
  assert.ok(Math.abs(zoom.height(0, 0, 4) - rest) < 0.01)
})

test('El zoom manual conserva sus límites y su valor después de una frenada o reinicio', () => {
  const zoom = new DrivingZoom()
  for (let i = 0; i < 20; i++) zoom.adjust(1)
  assert.equal(zoom.canZoomIn, false)
  const close = zoom.height(0, 0, 0, true)
  zoom.height(25, 0, 1)
  zoom.height(10, 1, 1)
  assert.equal(zoom.height(0, 0, 0, true), close)
  for (let i = 0; i < 20; i++) zoom.adjust(-1)
  assert.equal(zoom.canZoomOut, false)
  const transition = zoom.height(0, 0, 1 / 60)
  const far = zoom.height(0, 0, 2)
  assert.ok(close < transition && transition < far)
  assert.ok(Math.abs(close - 25.2) < 0.01 && Math.abs(far - 84) < 0.01)
})

test('La transición de zoom tarda lo mismo a 30, 60 y 144 FPS', () => {
  function run(fps) {
    const zoom = new DrivingZoom()
    zoom.adjust(1)
    let height = 0
    for (let i = 0; i < fps / 2; i++) height = zoom.height(25, 0, 1 / fps)
    return height
  }
  assert.ok(Math.abs(run(30) - run(60)) < 1e-8)
  assert.ok(Math.abs(run(144) - run(60)) < 1e-8)
})
