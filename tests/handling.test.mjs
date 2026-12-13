import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn, tick } from '../src/physics.ts'

const deg = Math.PI / 180
const fullGas = { gas: 1, brake: 0, hand: false, turn: 1 }

// Hold the arrow key, then release only the steering and measure recovery.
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
  test(mode + ' cierra una esquina de 90 grados a 36, 54 y 72 km/h', () => {
    for (const [speed, maxAdvance] of [
      [10, 3.4],
      [15, 5],
      [20, 9],
    ]) {
      for (const turn of [-1, 1]) {
        const s = spawn({ x: 0, y: 0 }, 0)
        s.u = speed
        s.gas = 1
        let advance = 0
        // Check the direction of travel, so a spin cannot masquerade as a tight corner.
        const direction = () => turn * (s.angle + Math.atan2(s.v, s.u))
        for (let i = 0; i < 90 && direction() < Math.PI / 2; i++) {
          tick(s, { ...fullGas, turn }, 'asphalt', assist)
          advance = Math.max(advance, s.x)
        }
        assert.ok(direction() >= Math.PI / 2 && advance <= maxAdvance)
        assert.ok(s.u > speed * 0.68 && Math.abs(Math.atan2(s.v, s.u)) < 15 * deg)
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
    assert.ok(s.steer > 0.7 && s.yaw > 0.25)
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
        assert.ok(c.maxSlip < 10 && c.extraRotation < 15 && c.yaw < 0.05)
        if (road === 'asphalt') assert.ok(c.heading > 120 && c.heading < 150 && c.speed > 10)
      }
    }
  })

  test(mode + ' arranca con las ruedas ya giradas y se estabiliza al soltar la dirección', () => {
    for (const turn of [-1, 1]) {
      for (const road of ['asphalt', 'grass', 'gravel', 'sidewalk']) {
        const s = spawn({ x: 0, y: 0 }, 0)
        const gas = { ...fullGas, turn }
        for (let i = 0; i < 30; i++) tick(s, { ...gas, gas: 0 }, road, assist)
        assert.ok(Math.abs(s.steer / deg - turn * 58) < 0.1)
        for (let i = 0; i < 60; i++) {
          tick(s, gas, road, assist)
          assert.ok(Math.abs(s.ar) < 4 * deg)
        }
        const speed = Math.hypot(s.u, s.v) * 3.6
        assert.ok(speed > (road === 'asphalt' ? (assist === 1 ? 18 : 21) : 16))
        const heading = s.angle
        assert.ok(heading * turn > 45 * deg && heading * turn < 60 * deg)
        for (let i = 0; i < 30; i++) {
          tick(s, { ...gas, turn: 0 }, road, assist)
          assert.ok(Math.abs(s.angle - heading) < 6 * deg)
        }
        assert.ok(Math.abs(s.yaw) < 0.05 && s.u * 3.6 > speed + 15)
      }
    }
  })

  test(mode + ' alcanza 58° en maniobras y permite soltar a mitad del giro', () => {
    for (const turn of [-1, 1]) {
      const s = spawn({ x: 0, y: 0 }, 0)
      for (let i = 0; i < 10; i++) tick(s, { ...fullGas, turn }, 'asphalt', assist)
      assert.ok(Math.abs(s.steer / deg - turn * 58) < 0.1)
      const c = corner(assist, 0, 92, { ...fullGas, turn })
      assert.ok(c.heading > 78 && c.heading < 95 && c.extraRotation < 11)
    }
  })

  test(mode + ' sale de parado con empuje inmediato y acelera en recta sin desviarse', () => {
    const s = spawn({ x: 0, y: 0 }, 0)
    for (let frame = 1; frame <= (assist === 1 ? 177 : 168); frame++) {
      tick(s, { ...fullGas, turn: 0 }, 'asphalt', assist)
      if (frame === 6) assert.ok(s.u * 3.6 > 4)
      if (frame === 30) assert.ok(s.u * 3.6 > 30)
      if (frame === 60) assert.ok(s.u * 3.6 > 50 && !s.launching)
      if (frame === (assist === 1 ? 79 : 71)) assert.ok(s.u * 3.6 > 60)
    }
    assert.ok(s.u * 3.6 > 100)
    assert.equal(s.y, 0)
    assert.equal(s.angle, 0)
  })

  test(mode + ' solo activa el empuje inicial desde parado y lo corta con los frenos', () => {
    const straight = { ...fullGas, turn: 0 }
    for (const interrupted of [{ brake: 1 }, { hand: true }, { gas: 0 }]) {
      const s = spawn({ x: 0, y: 0 }, 0)
      for (let i = 0; i < 15; i++) tick(s, straight, 'asphalt', assist)
      assert.ok(s.launching)
      tick(s, { ...straight, ...interrupted }, 'asphalt', assist)
      assert.equal(s.launching, false)
      tick(s, straight, 'asphalt', assist)
      assert.ok(s.u > 1 && !s.launching)
      s.u = 0
      tick(s, straight, 'asphalt', assist)
      assert.ok(s.launching)
    }
  })

  test(mode + ' desliza la trasera gradualmente sin usar el freno de mano', () => {
    for (const side of [-1, 1]) {
      for (const [amount, min, max] of [
        [0.3, 3, 5],
        [0.6, 8, 13],
        [1, 23, 33],
      ]) {
        const s = spawn({ x: 0, y: 0 }, 0)
        s.u = 15
        s.gas = 1
        for (let frame = 0; frame < 30; frame++) {
          tick(s, { ...fullGas, turn: side * amount }, 'asphalt', assist)
          if (frame >= 15) {
            const slip = (-side * s.ar) / deg
            assert.ok(slip > min && slip < max)
          }
        }
        for (let i = 0; i < 20; i++) tick(s, { ...fullGas, turn: 0 }, 'asphalt', assist)
        assert.ok(Math.abs(s.ar) < deg && Math.abs(s.yaw) < 0.1)
      }
    }
  })

  test(mode + ' permite dosificar el giro con la duración de la pulsación', () => {
    const tap = corner(assist, 15, 6)
    const medium = corner(assist, 15, 15)
    const held = corner(assist, 15, 30)
    assert.ok(tap.heading < 15 && tap.maxSlip < 10)
    assert.ok(medium.heading > 30 && medium.heading < 52)
    assert.ok(held.heading > 80 && held.heading < 100 && held.extraRotation < 7)
  })

  test(mode + ' apunta hacia el interior de la curva y al levantar el pie reduce el derrape', () => {
    const s = spawn({ x: 0, y: 0 }, 0)
    s.u = 15
    s.gas = 1
    for (let i = 0; i < 14; i++) tick(s, fullGas, 'asphalt', assist)
    const coast = { ...s }
    for (let i = 14; i < 36; i++) {
      tick(s, fullGas, 'asphalt', assist)
      tick(coast, { ...fullGas, gas: 0 }, 'asphalt', assist)
      // Body angle relative to the actual trajectory, independent of tire slip.
      if (i >= 18) {
        const drift = -Math.atan2(s.v, s.u) / deg
        assert.ok(drift > 4 && drift < 12)
      }
    }
    assert.ok(s.rearSlip > coast.rearSlip + 3 * deg)
    assert.ok(s.angle > coast.angle + 2 * deg)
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
          if (i === 5) assert.ok(s.yaw < 0)
        }
        assert.ok(s.angle < first - 30 * deg)
        const exit = s.angle
        for (let i = 0; i < 30; i++) {
          tick(s, { ...fullGas, turn: 0 }, road, assist)
          assert.ok(Math.abs(s.angle - exit) < 8 * deg)
        }
        assert.ok(s.rearSlip < deg && Math.abs(s.yaw) < 0.05)
      }
    }
  })

  test(mode + ' recupera la trayectoria al soltar la dirección, incluso con gas a fondo', () => {
    for (const speed of [6, 10, 15, 20, 30, 45, 55]) {
      for (const duration of [30, 60, 120]) {
        const c = corner(assist, speed, duration)
        assert.ok(c.maxSlip < (assist === 1 ? 30 : 34))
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

  test(mode + ' hace un trompo al mantener Espacio aunque se suelte la dirección', () => {
    for (const turn of [-1, 1]) {
      for (const road of ['asphalt', 'grass']) {
        const start = spawn({ x: 0, y: 0 }, 0)
        const straight = { ...fullGas, turn: 0 }
        for (let i = 0; i < 180 && start.u < 60 / 3.6; i++) tick(start, straight, road, assist)
        assert.ok(start.u >= 60 / 3.6)
        for (let i = 0; i < 18; i++) tick(start, { ...fullGas, turn, hand: true }, road, assist)
        for (const steering of [turn, 0]) {
          const s = { ...start }
          const hold = { ...fullGas, turn: steering, hand: true }
          // A tight circle is not a spin. The car must slide backwards while still rotating.
          let backwards = false
          for (let i = 18; i < 120; i++) {
            tick(s, hold, road, assist)
            if (s.u < -2 && s.yaw * turn > 1) backwards = true
          }
          assert.ok(backwards && s.angle * turn > Math.PI)
          for (let i = 0; i < 120; i++) tick(s, hold, road, assist)
          assert.ok(Math.hypot(s.u, s.v) < 0.1 && Math.abs(s.yaw) < 0.05)
          for (let i = 0; i < 60; i++) tick(s, straight, road, assist)
          assert.ok(s.u > 10 && Math.abs(s.yaw) < 0.05)
        }
      }
    }
  })

  test(mode + ' corta el trompo al soltar Espacio de lado o hacia atrás', () => {
    for (const turn of [-1, 1]) {
      for (const road of ['asphalt', 'grass']) {
        const start = spawn({ x: 0, y: 0 }, 0)
        const straight = { ...fullGas, turn: 0 }
        for (let i = 0; i < 180 && start.u < 60 / 3.6; i++) tick(start, straight, road, assist)
        for (let frame = 1; frame <= 84; frame++) {
          tick(start, { ...fullGas, turn, hand: true }, road, assist)
          if (![54, 60, 72, 84].includes(frame)) continue
          assert.ok(start.yaw * turn > 3)
          for (const gas of [0, 1]) {
            const s = { ...start }
            for (let i = 1; i <= 60; i++) {
              tick(s, { ...straight, gas }, road, assist)
              assert.ok(Math.abs(s.angle - start.angle) < 20 * deg)
              if (i >= 12) assert.ok(Math.abs(s.yaw) < 0.15)
            }
            assert.ok(!s.catchingSpin)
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

  test(mode + ' deja deslizar la trasera al soltar Espacio y recupera el agarre al levantar el pie', () => {
    for (const road of ['asphalt', 'grass']) {
      for (const turn of [-1, 1]) {
        const s = spawn({ x: 0, y: 0 }, 0)
        const straight = { ...fullGas, turn: 0 }
        for (let i = 0; i < 180 && s.u * 3.6 < 60; i++) tick(s, straight, road, assist)
        for (let i = 0; i < 18; i++) tick(s, { ...fullGas, turn, hand: true }, road, assist)
        const heading = s.angle
        const counter = { ...s }
        for (let i = 1; i <= 42; i++) {
          tick(s, { ...straight, gas: 0 }, road, assist)
          tick(counter, { ...fullGas, turn: -turn }, road, assist)
          const drift = (-turn * Math.atan2(s.v, s.u)) / deg
          assert.ok(drift > -1 && drift < 28)
          assert.ok(Math.abs(s.angle - heading) < 12 * deg)
          if (i === 18) {
            assert.ok(drift > 5 && drift < 14)
            assert.ok((counter.angle - heading) * turn < -10 * deg)
          }
        }
        assert.ok(s.rearSlip < deg && Math.abs(s.yaw) < 0.05)
      }
    }
  })

  test(mode + ' dosifica el derrape con gas y permite ajustar la salida con toques de dirección', () => {
    for (const turn of [-1, 1]) {
      for (const road of ['asphalt', 'grass']) {
        const start = spawn({ x: 0, y: 0 }, 0)
        const straight = { ...fullGas, turn: 0 }
        for (let i = 0; i < 180 && start.u * 3.6 < 60; i++) tick(start, straight, road, assist)
        for (let i = 0; i < 18; i++) tick(start, { ...fullGas, turn, hand: true }, road, assist)

        // Compare identical entries. Tap the steering for four frames during the slide.
        function exit(gas, correction = 0) {
          const s = { ...start }
          for (let i = 0; i < 30; i++) {
            const steer = i >= 16 && i < 20 ? turn * correction : 0
            tick(s, { ...straight, turn: steer, gas }, road, assist)
          }
          const drift = (-turn * Math.atan2(s.v, s.u)) / deg
          const heading = (turn * (s.angle - start.angle)) / deg
          for (let i = 0; i < 48; i++) tick(s, straight, road, assist)
          assert.ok(s.rearSlip < deg && Math.abs(s.yaw) < 0.05)
          return { drift, heading }
        }

        const coast = exit(0)
        const half = exit(0.5)
        const power = exit(1)
        const tighter = exit(1, 1)
        const wider = exit(1, -1)
        assert.ok(coast.drift < 1 && half.drift > coast.drift && half.drift < power.drift)
        assert.ok(power.drift > 6 && power.drift < 13)
        assert.ok(tighter.heading > power.heading + 2 && wider.heading < power.heading - 2)
        assert.ok(wider.drift > 0 && wider.drift < power.drift)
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
      assert.ok(surface.speed < previous.speed && surface.speed > asphalt.speed * 0.86)
      assert.ok(surface.angle < asphalt.angle && surface.angle > asphalt.angle * 0.9)
      previous = surface
    }
  })
}

test('Sport permite una deriva mayor sin perder la capacidad de recuperar la trayectoria', () => {
  for (const [speed, frames] of [
    [15, 30],
    [20, 60],
  ]) {
    const easy = corner(1, speed, frames)
    const sport = corner(0.35, speed, frames)
    assert.ok(sport.maxSlip > easy.maxSlip + 2)
    assert.ok(sport.heading > easy.heading + 3)
    assert.ok(sport.extraRotation < 7 && sport.yaw < 0.05)
  }
})
