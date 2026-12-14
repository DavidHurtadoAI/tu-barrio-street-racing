import test from 'node:test'
import assert from 'node:assert/strict'
import { coupe, lateralGrip } from '../src/car.ts'
import { spawn, tick } from '../src/physics.ts'

const deg = Math.PI / 180
const fullGas = { gas: 1, brake: 0, hand: false, turn: 1 }

// Release steering and handbrake, then measure recovery under power.
function corner(assist, speed, frames, input = fullGas, surface = 'asphalt') {
  const s = spawn({ x: 0, y: 0 }, 0)
  s.u = speed
  let maxSlip = 0,
    extraRotation = 0,
    heading = 0
  for (let i = 0; i < frames + 60; i++) {
    tick(s, i < frames ? input : { ...fullGas, turn: 0 }, surface, assist)
    maxSlip = Math.max(maxSlip, Math.abs(s.ar) / deg)
    if (i === frames - 1) heading = s.angle
    if (i >= frames) extraRotation = Math.max(extraRotation, Math.abs(s.angle - heading) / deg)
  }
  return { maxSlip, extraRotation, yaw: Math.abs(s.yaw), heading: Math.abs(heading) / deg, speed: s.u }
}

for (const [mode, assist] of [
  ['Accesible', 1],
  ['Sport', 0.35],
]) {
  test(mode + ' gira 90 grados con un radio que aumenta con la velocidad', () => {
    for (const turn of [-1, 1]) {
      let previousAdvance = 0
      for (const [speed, maxAdvance] of [
        [8, 3],
        [10, 3.6],
        [50 / 3.6, 4.8],
        [15, 5.3],
        [60 / 3.6, 5.8],
        [75 / 3.6, 7.5],
        [90 / 3.6, 9.1],
        [120 / 3.6, 14],
        [150 / 3.6, 20],
      ]) {
        const s = spawn({ x: 0, y: 0 }, 0)
        s.u = speed
        s.gas = 1
        let advance = 0
        // Check the direction of travel, so a spin cannot masquerade as a tight corner.
        const direction = () => turn * (s.angle + Math.atan2(s.v, s.u))
        for (let i = 0; i < 200 && direction() < Math.PI / 2; i++) {
          tick(s, { ...fullGas, turn }, 'asphalt', assist)
          advance = Math.max(advance, s.x)
          assert.ok(s.rearSlip < 5 * deg)
        }
        assert.ok(direction() >= Math.PI / 2 && advance <= maxAdvance && advance > previousAdvance)
        previousAdvance = advance
        // In a tight turn the center of mass moves into the curve ahead of
        // the rear axle. Outward slip, in contrast, must stay small.
        const inward = turn * Math.atan2(s.v, s.u)
        assert.ok(s.u > speed * 0.75 && inward > -5 * deg && inward < 30 * deg)
        const end = s.angle
        for (let i = 0; i < 60; i++) {
          tick(s, { ...fullGas, turn: 0 }, 'asphalt', assist)
          assert.ok(Math.abs(s.angle - end) < 12 * deg)
        }
        assert.ok(Math.abs(s.yaw) < 0.05)
      }
    }
  })

  test(mode + ' responde al volante en 100 ms y vuelve al centro', () => {
    const s = spawn({ x: 0, y: 0 }, 0)
    s.u = 7
    for (let i = 0; i < 6; i++) tick(s, fullGas, 'asphalt', assist)
    assert.ok(s.steer > 0.14 && s.yaw > 0.2)
    for (let i = 0; i < 8; i++) tick(s, { ...fullGas, turn: 0 }, 'asphalt', assist)
    assert.ok(Math.abs(s.steer) < 0.02)
  })

  test(mode + ' sale con tracción y conserva velocidad fuera del asfalto', () => {
    for (const surface of ['grass', 'gravel', 'dirt', 'sidewalk', 'cobblestone', 'unpaved']) {
      const s = spawn({ x: 0, y: 0 }, 0)
      for (let i = 0; i < 180; i++) tick(s, { ...fullGas, turn: 0 }, surface, assist)
      assert.ok(s.u * 3.6 > 37, surface)
      const moving = spawn({ x: 0, y: 0 }, 0)
      moving.u = 15
      for (let i = 0; i < 180; i++) tick(moving, { ...fullGas, turn: 0, gas: 0 }, surface, assist)
      assert.ok(moving.u * 3.6 > 49, surface)
    }
  })

  test(mode + ' permite salir a fondo con la dirección girada en ambos sentidos', () => {
    for (const turn of [-1, 1]) {
      for (const road of ['asphalt', 'sidewalk', 'gravel', 'grass']) {
        const c = corner(assist, 0, 120, { ...fullGas, turn }, road)
        assert.ok(c.maxSlip < 5 && c.extraRotation < 15 && c.yaw < 0.05)
        if (road === 'asphalt') assert.ok(c.heading > 180 && c.heading < 225 && c.speed > 12)
      }
    }
  })

  test(mode + ' arranca con las ruedas ya giradas y se estabiliza al soltar la dirección', () => {
    for (const turn of [-1, 1]) {
      for (const road of ['asphalt', 'grass', 'gravel', 'sidewalk']) {
        const s = spawn({ x: 0, y: 0 }, 0)
        const gas = { ...fullGas, turn }
        for (let i = 0; i < 30; i++) tick(s, { ...gas, gas: 0 }, road, assist)
        assert.ok(s.steer * turn >= 60 * deg && Math.abs(s.steer - turn * coupe.steer) < 0.001)
        for (let i = 0; i < 60; i++) {
          tick(s, gas, road, assist)
          assert.ok(Math.abs(s.ar) < 4 * deg)
        }
        const speed = Math.hypot(s.u, s.v) * 3.6
        assert.ok(speed > (road === 'asphalt' ? 18 : 15))
        const heading = s.angle
        assert.ok(heading * turn > 55 * deg && heading * turn < 80 * deg)
        for (let i = 0; i < 30; i++) {
          tick(s, { ...gas, turn: 0 }, road, assist)
          assert.ok(Math.abs(s.angle - heading) < 12 * deg)
        }
        assert.ok(Math.abs(s.yaw) < 0.05 && s.u * 3.6 > speed + 10)
      }
    }
  })

  test(mode + ' reduce el ángulo máximo de dirección al ganar velocidad', () => {
    for (const turn of [-1, 1]) {
      let previous = Infinity
      for (const speed of [0, 10, 20, 30]) {
        const s = spawn({ x: 0, y: 0 }, 0)
        s.u = speed
        for (let i = 0; i < 15; i++) tick(s, { ...fullGas, gas: 0, turn }, 'asphalt', assist)
        assert.ok(s.steer * turn > 0 && s.steer * turn < previous)
        previous = s.steer * turn
      }
    }
  })

  test(mode + ' acelera sin desviarse y sin saltos de potencia', () => {
    const s = spawn({ x: 0, y: 0 }, 0)
    for (let frame = 1; frame <= 300; frame++) {
      const previous = s.u
      tick(s, { ...fullGas, turn: 0 }, 'asphalt', assist)
      assert.ok(s.u >= previous && (s.u - previous) * 60 < 11.5)
      if (frame === 60) assert.ok(s.u * 3.6 > 34)
      if (frame === 120) assert.ok(s.u * 3.6 > 70)
      if (frame === 180) assert.ok(s.u * 3.6 > 100)
    }
    assert.ok(s.u * 3.6 > 100)
    assert.equal(s.y, 0)
    assert.equal(s.angle, 0)
  })

  test(mode + ' conserva el agarre trasero a fondo incluso al mantener la dirección', () => {
    for (const road of ['asphalt', 'grass', 'wet']) {
      for (const speed of [6, 10, 15, 20, 30, 45]) {
        for (const turn of [-1, -0.5, 0.3, 0.75, 1]) {
          const s = spawn({ x: 0, y: 0 }, 0)
          s.u = speed
          s.gas = 1
          for (let i = 0; i < 180; i++) {
            const grip = lateralGrip(Math.abs(s.u))
            tick(s, { ...fullGas, turn }, road, assist)
            assert.ok(s.rearSlip < 5 * deg)
            assert.ok(s.u > 0 && Math.abs(s.ay) < 12.1 * grip)
          }
        }
      }
    }
  })

  test(mode + ' permite dosificar el giro con la duración de la pulsación', () => {
    const tap = corner(assist, 15, 6)
    const medium = corner(assist, 15, 15)
    const held = corner(assist, 15, 30)
    assert.ok(tap.heading > 2.5 && tap.heading < 4.5 && tap.maxSlip < 2)
    assert.ok(tap.heading + tap.extraRotation < 7)
    assert.ok(medium.heading > 20 && medium.maxSlip < 5)
    assert.ok(held.heading > 60 && held.extraRotation < 8)
  })

  test(mode + ' enlaza dos curvas opuestas sin trompo ni rebote al soltar', () => {
    for (const road of ['asphalt', 'grass']) {
      for (const speed of [13, 16, 20, 27]) {
        const s = spawn({ x: 0, y: 0 }, 0)
        s.u = speed
        s.gas = 1
        for (let i = 0; i < 27; i++) tick(s, fullGas, road, assist)
        const first = s.angle
        for (let i = 0; i < 27; i++) {
          tick(s, { ...fullGas, turn: -1 }, road, assist)
          if (i === 20) assert.ok(s.yaw < 0)
        }
        assert.ok(s.angle < first && s.yaw < -0.18)
        const exit = s.angle
        for (let i = 0; i < 30; i++) {
          tick(s, { ...fullGas, turn: 0 }, road, assist)
          assert.ok(Math.abs(s.angle - exit) < 12 * deg)
        }
        assert.ok(s.rearSlip < 2 * deg && Math.abs(s.yaw) < 0.1)
      }
    }
  })

  test(mode + ' recupera la trayectoria al soltar la dirección, incluso con gas a fondo', () => {
    for (const speed of [6, 10, 15, 20, 30, 45, 55]) {
      for (const duration of [30, 60, 120]) {
        const c = corner(assist, speed, duration)
        assert.ok(c.maxSlip < 6)
        assert.ok(c.extraRotation < 13 && c.yaw < 0.1)
      }
    }
  })

  test(mode + ' conserva el control al frenar en curva', () => {
    for (const speed of [15, 25, 40]) {
      const c = corner(assist, speed, 60, { ...fullGas, gas: 0, brake: 1 })
      assert.ok(c.maxSlip < 12 && c.extraRotation < 12)
    }
  })

  test(mode + ' aumenta el derrape progresivamente con Espacio en ambos sentidos', () => {
    for (const turn of [-1, 1]) {
      for (const road of ['asphalt', 'grass']) {
        const s = spawn({ x: 0, y: 0 }, 0)
        s.u = 15
        s.gas = 1
        let last = 0
        for (let frame = 1; frame <= 75; frame++) {
          tick(s, { ...fullGas, turn, hand: true }, road, assist)
          if (frame % 15 === 0) {
            assert.ok(-turn * s.ar > last + 0.25 * deg)
            last = -turn * s.ar
          }
          if (frame === 15) assert.ok(s.rearSlip > 3 * deg && s.rearSlip < 10 * deg)
          if (frame === 30) {
            assert.ok(s.rearSlip > (assist === 1 ? 14 : 18) * deg && s.rearSlip < 25 * deg)
            assert.ok(-turn * Math.atan2(s.v, s.u) > (assist === 1 ? 3 : 6) * deg)
          }
          if (frame === 60) {
            const drift = -turn * Math.atan2(s.v, s.u)
            assert.ok(drift > (assist === 1 ? 14 : 20) * deg && drift < 26 * deg)
          }
        }
        // Check the body against its actual direction of travel too.
        const drift = -turn * Math.atan2(s.v, s.u)
        assert.ok(drift > (assist === 1 ? 15 : 21) * deg && drift < 27 * deg)
      }
    }
  })

  test(mode + ' cierra la trayectoria en derrape sin perder el impulso de salida', () => {
    for (const turn of [-1, 1]) {
      for (const [speed, maxAdvance] of [
        [60, 10.5],
        [90, 17],
        [120, 28],
        [150, 43],
      ]) {
        const s = spawn({ x: 0, y: 0 }, 0)
        s.u = speed / 3.6
        s.gas = 1
        const direction = () => turn * (s.angle + Math.atan2(s.v, s.u))
        for (let i = 0; i < 105 && direction() < Math.PI / 2; i++) {
          tick(s, { ...fullGas, turn, hand: true }, 'asphalt', assist)
          assert.ok(s.x < maxAdvance && s.rearSlip < 34 * deg)
        }
        assert.ok(direction() >= Math.PI / 2)
        assert.ok(Math.hypot(s.u, s.v) * 3.6 > speed * 0.6)
      }
    }
  })

  test(mode + ' permite iniciar un derrape en plena curva rápida y salir sin rebote', () => {
    for (const speed of [90, 120, 150]) {
      for (const turn of [-1, 1]) {
        const s = spawn({ x: 0, y: 0 }, 0)
        s.u = speed / 3.6
        s.gas = 1
        for (let i = 0; i < 12; i++) tick(s, { ...fullGas, turn }, 'asphalt', assist)
        assert.ok(s.rearSlip < 5 * deg)
        for (let i = 0; i < 60; i++) tick(s, { ...fullGas, turn, hand: true }, 'asphalt', assist)
        const drift = -turn * Math.atan2(s.v, s.u)
        assert.ok(drift > (assist === 1 ? 17 : 21) * deg && drift < 30 * deg)
        const heading = s.angle
        for (let i = 0; i < 30; i++) {
          tick(s, { ...fullGas, turn: 0 }, 'asphalt', assist)
          assert.ok(Math.abs(s.angle - heading) < 10 * deg)
          assert.ok(turn * s.yaw > -75 * deg)
        }
        assert.ok(s.rearSlip < deg && Math.abs(s.yaw) < 0.05)
      }
    }
  })

  test(mode + ' permite mantener Espacio sin trompo incluso al combinar los dos frenos', () => {
    for (const speed of [8, 15, 25, 40]) {
      for (const road of ['asphalt', 'grass', 'wet']) {
        for (const brake of [0, 1]) {
          const s = spawn({ x: 0, y: 0 }, 0)
          s.u = speed
          for (let i = 0; i < 240; i++) {
            tick(s, { turn: 1, brake, gas: 1 - brake, hand: true }, road, assist)
            assert.ok(s.rearSlip < 34 * deg && s.u > -0.1)
            assert.ok(s.gear > 0)
          }
        }
      }
    }
  })

  test(mode + ' frena en recta sin iniciar un trompo por mantener Espacio', () => {
    const s = spawn({ x: 0, y: 0 }, 0)
    s.u = 15
    for (let i = 0; i < 300; i++) tick(s, { ...fullGas, turn: 0, hand: true }, 'asphalt', assist)
    assert.ok(Math.abs(s.u) < 0.1)
    assert.equal(s.angle, 0)
    assert.equal(s.y, 0)
  })

  test(mode + ' permite enlazar un derrape con una curva en sentido contrario', () => {
    for (const speed of [15, 20, 25, 30]) {
      for (const road of ['asphalt', 'grass']) {
        const s = spawn({ x: 0, y: 0 }, 0)
        s.u = speed
        for (let i = 0; i < 75; i++) tick(s, { ...fullGas, hand: true }, road, assist)
        const heading = s.angle
        for (let i = 0; i < 36; i++) {
          tick(s, { ...fullGas, turn: -1 }, road, assist)
          assert.ok(s.angle - heading < 12 * deg)
          if (i >= 15) assert.ok(s.yaw < 0)
        }
        assert.ok(s.angle < heading - 35 * deg && s.u > 0)
        for (let i = 0; i < 30; i++) tick(s, { ...fullGas, turn: 0 }, road, assist)
        assert.ok(s.rearSlip < deg && Math.abs(s.yaw) < 0.05)
      }
    }
  })

  test(mode + ' recupera agarre al soltar Espacio, con y sin gas', () => {
    for (const turn of [-1, 1]) {
      for (const road of ['asphalt', 'grass']) {
        const s = spawn({ x: 0, y: 0 }, 0)
        s.u = 15
        for (let i = 0; i < 60; i++) tick(s, { ...fullGas, turn, hand: true }, road, assist)
        for (const gas of [0, 1]) {
          const exit = { ...s }
          for (let i = 1; i <= 60; i++) {
            tick(exit, { ...fullGas, turn: 0, gas }, road, assist)
            if (i === 1) assert.ok(exit.rearSlip > 0.8 * s.rearSlip)
            if (i === 24) assert.ok(exit.rearSlip < 0.8 * s.rearSlip)
            assert.ok(Math.abs(exit.angle - s.angle) < 15 * deg)
          }
          assert.ok(exit.rearSlip < deg && Math.abs(exit.yaw) < 0.05 && exit.u > 0)
        }
      }
    }
  })

  test(mode + ' pierde algo de tracción fuera de pista y mantiene la respuesta al giro', () => {
    function measure(road) {
      const s = spawn({ x: 0, y: 0 }, 0)
      for (let i = 0; i < 120; i++) tick(s, { ...fullGas, turn: 0 }, road, assist)
      return { speed: s.u, angle: corner(assist, 60 / 3.6, 30, fullGas, road).heading }
    }
    const asphalt = measure('asphalt')
    let previous = asphalt
    for (const road of ['sidewalk', 'gravel', 'dirt', 'grass']) {
      const surface = measure(road)
      assert.ok(surface.speed < previous.speed && surface.speed > asphalt.speed * 0.63)
      assert.ok(surface.angle < asphalt.angle && surface.angle > asphalt.angle * 0.67)
      previous = surface
    }
  })
}

test('Sport permite más derrape con Espacio y ambos perfiles recuperan el agarre', () => {
  for (const speed of [15, 20]) {
    const hand = { ...fullGas, hand: true }
    const easy = corner(1, speed, 75, hand)
    const sport = corner(0.35, speed, 75, hand)
    assert.ok(sport.maxSlip > easy.maxSlip + 3)
    assert.ok(sport.heading > easy.heading + 3)
    for (const c of [easy, sport]) assert.ok(c.extraRotation < 15 && c.yaw < 0.1)
  }
})
