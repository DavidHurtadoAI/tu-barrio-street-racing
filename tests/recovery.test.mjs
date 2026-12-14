import assert from 'node:assert/strict'
import test from 'node:test'
import { sportAssist } from '../src/assists.ts'
import { spawn, tick } from '../src/physics.ts'

const gas = { gas: 1, brake: 0, turn: 0, hand: false }
const kmh = (s) => Math.hypot(s.u, s.v) * 3.6

function approachCorner(assist) {
  const s = spawn({ x: 0, y: 0 }, 0)
  for (let i = 0; i < 240 && kmh(s) < 60; i++) tick(s, gas, 'asphalt', assist)
  assert.ok(kmh(s) >= 60)
  return s
}

for (const [mode, assist] of [
  ['Sport', sportAssist],
  ['Accesible', 1],
]) {
  for (const [scenario, frames, hand, brake, deadline] of [
    ['el acelerador a fondo', 60, false, 0, 30],
    ['un toque de freno de mano', 15, true, 0, 30],
    ['el freno de mano sostenido', 75, true, 0, 55],
    ['el freno de pie', 45, false, 1, 55],
  ]) {
    test(mode + ' recupera los 60 km/h tras girar con ' + scenario, () => {
      const s = approachCorner(assist)
      for (let i = 0; i < frames; i++) {
        tick(s, { turn: 1, hand, brake, gas: 1 - brake }, 'asphalt', assist)
        assert.ok(s.rpm >= 900 && s.gear >= 1)
      }
      assert.ok(s.angle > 0.05 && s.u > 0)
      if (hand || brake) assert.ok(kmh(s) < 60)
      const exit = s.angle
      for (let i = 0; i < deadline; i++) {
        tick(s, gas, 'asphalt', assist)
        assert.ok(Math.abs(s.angle - exit) < 0.25)
      }
      assert.ok(kmh(s) >= 60 && s.rearSlip < 0.02)
    })
  }
}

test('El coche no gana velocidad por soltar el freno de mano sin dar gas', () => {
  const s = approachCorner(sportAssist)
  for (let i = 0; i < 60; i++) tick(s, { ...gas, turn: 1, hand: true, gas: 0 }, 'asphalt')
  const speed = kmh(s)
  for (let i = 0; i < 90; i++) {
    tick(s, { ...gas, gas: 0 }, 'asphalt')
    assert.ok(kmh(s) <= speed)
  }
  assert.ok(Math.abs(s.yaw) < 0.05)
})
