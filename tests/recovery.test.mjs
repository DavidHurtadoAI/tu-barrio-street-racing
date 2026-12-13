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
  assert.equal(s.recovery, 0)
  return s
}

for (const [mode, assist] of [
  ['Sport', sportAssist],
  ['Accesible', 1],
]) {
  for (const [scenario, frames, handFrames, brake, deadline] of [
    ['el acelerador a fondo', 30, 0, 0, 33],
    ['toque de freno de mano', 36, 12, 0, 33],
    ['freno de mano soltado antes del trompo', 42, 30, 0, 48],
    ['freno de pie', 45, 0, 1, 40],
  ]) {
    test(mode + ' recupera los 60 km/h tras girar con ' + scenario, () => {
      const s = approachCorner(assist)
      for (let i = 0; i < frames; i++) {
        tick(s, { turn: 1, hand: i < handFrames, brake, gas: 1 - brake }, 'asphalt', assist)
        assert.ok(s.rpm > 3600)
      }
      assert.equal(s.gear, 1)
      const angle = (s.angle * 180) / Math.PI
      assert.ok(angle > (brake ? 55 : 75) && angle < 108)
      assert.ok(kmh(s) < 55)
      for (let i = 0; i < deadline; i++) tick(s, gas, 'asphalt', assist)
      assert.ok(kmh(s) >= 60)
    })
  }
}

test('El empuje de salida requiere gas y cesa al recuperar la velocidad de entrada', () => {
  const s = approachCorner(sportAssist)
  for (let i = 0; i < 30; i++) tick(s, { ...gas, turn: 1 }, 'asphalt')
  assert.ok(s.recovery > 0 && kmh(s) < s.entrySpeed * 3.6)
  const checkNoBoost = (input) => {
    const active = { ...s }
    const inactive = { ...s, entrySpeed: 0 }
    tick(active, input, 'asphalt')
    tick(inactive, input, 'asphalt')
    assert.equal(active.u, inactive.u)
  }
  checkNoBoost({ ...gas, gas: 0 })
  for (let i = 0; i < 36; i++) tick(s, gas, 'asphalt')
  assert.ok(s.recovery > 0 && kmh(s) >= s.entrySpeed * 3.6)
  checkNoBoost(gas)
  for (let i = 0; i < 60; i++) tick(s, gas, 'asphalt')
  assert.equal(s.recovery, 0)
})
