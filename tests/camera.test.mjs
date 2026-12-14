import test from 'node:test'
import assert from 'node:assert/strict'
import { DrivingZoom } from '../src/camera.ts'
import { Suspension } from '../src/suspension.ts'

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
