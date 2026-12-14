import { coupe as car, lateralGrip } from './car.ts'
import { closest, dir, dist, shift, type City, type Course, type Line, type P } from './geo.ts'
import { samplePath } from './race.ts'
import { commands, sportAssist } from './assists.ts'
export const step = 1 / 60
// Re-evaluate the steering aid midway through each tick to prevent oscillation
// at high lateral grip. Integrate tire forces and impacts in smaller steps.
const controlsPerTick = 2
const controlStep = step / controlsPerTick
const substeps = 4
const dt = controlStep / substeps
const loadResponse = 1 - Math.exp(-dt / 0.0256)
export type Input = { gas: number; brake: number; turn: number; hand: boolean }
const clamp = (x: number, l: number, h: number) => Math.max(l, Math.min(x, h))
const approach = (x: number, target: number, rate: number) => x + clamp(target - x, -rate, rate)
export function spawn(p: P, angle: number) {
  return {
    ...p,
    angle,
    u: 0,
    v: 0,
    yaw: 0,
    steer: 0,
    gas: 0,
    brake: 0,
    hand: false,
    turn: 0,
    handPressure: 0,
    rpm: 900,
    gear: 1,
    ax: 0,
    ay: 0,
    af: 0,
    ar: 0,
    fy: 0,
    ry: 0,
    load: 0,
    slip: 0,
    rearSlip: 0,
    surface: 'asphalt',
    spin: 0,
  }
}
export type Car = ReturnType<typeof spawn>
const surface: Record<string, [number, number]> = {
  asphalt: [1.22, 0.015],
  grass: [0.94, 0.028],
  gravel: [1.02, 0.023],
  dirt: [0.98, 0.025],
  paving_stones: [1.08, 0.019],
  sidewalk: [1.14, 0.018],
  wet: [0.76, 0.018],
  cobblestone: [1, 0.023],
}
surface.unpaved = surface.dirt
surface.ground = surface.dirt
surface.fine_gravel = surface.gravel
surface.compacted = surface.gravel
surface.sett = surface.cobblestone
export class Terrain {
  cells = new Map<string, Line[]>()
  private put(l: Line) {
    const pad = l.w / 2 + 4
    for (
      let x = Math.floor((Math.min(l.a.x, l.b.x) - pad) / 20);
      x <= Math.floor((Math.max(l.a.x, l.b.x) + pad) / 20);
      x++
    )
      for (
        let y = Math.floor((Math.min(l.a.y, l.b.y) - pad) / 20);
        y <= Math.floor((Math.max(l.a.y, l.b.y) + pad) / 20);
        y++
      ) {
        const key = x + ',' + y
        if (!this.cells.has(key)) this.cells.set(key, [])
        this.cells.get(key)!.push(l)
      }
  }
  constructor(city: City, track?: Course, lab = false) {
    city.roads.forEach((l) => this.put(l))
    city.walls.forEach(({ pts }) =>
      pts.forEach((a, i) => this.put({ a, b: pts[(i + 1) % pts.length], kind: 'wall', w: 0, name: '' })),
    )
    if (track) {
      const p = track.path[0],
        d = dir(p, track.path[1])
      const w = this.gridWidth(p)
      for (const side of [-1, 1]) {
        this.barrier(shift(p, d, -1.55 * 3.5, side * (w / 2 + 0.22)), d, 1.55 * 8, 0.44)
        if (lab)
          samplePath(track.path, 13).forEach((q, i) => {
            if (i % 2 === 0) this.barrier(shift(q, q.angle, 0, side * 7.5), q.angle, 4, 0.55)
          })
      }
    }
  }
  gridWidth(p: P) {
    return this.nearby(p).find((l) => l.w && dist(p, closest(p, l.a, l.b)) < 0.1)?.w ?? 10
  }
  barrier(p: P, angle: number, length: number, width: number) {
    const corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([u, v]) => shift(p, angle, (u * length) / 2, (v * width) / 2))
    corners.forEach((a, i) => this.put({ a, b: corners[(i + 1) % 4], kind: 'wall', w: 0, name: '' }))
  }
  nearby(p: P) {
    return this.cells.get(Math.floor(p.x / 20) + ',' + Math.floor(p.y / 20)) ?? []
  }
  at(p: P) {
    let ground = 'grass',
      min = 2
    for (const l of this.nearby(p))
      if (l.w) {
        const d = dist(p, closest(p, l.a, l.b)) - l.w / 2
        if (d < min) {
          ground = d <= 0 ? l.kind : 'sidewalk'
          min = d
        }
      }
    return ground
  }
  collide(s: Car) {
    const c = Math.cos(s.angle),
      h = Math.sin(s.angle)
    for (const wall of this.nearby(s))
      if (!wall.w)
        for (const offset of [-1.12, 0, 1.12]) {
          const p = shift(s, s.angle, offset),
            q = closest(p, wall.a, wall.b),
            d = dist(p, q)
          if (d >= 0.94 || !d) continue
          const x = (p.x - q.x) / d,
            y = (p.y - q.y) / d
          s.x += x * (0.941 - d)
          s.y += y * (0.941 - d)
          const nx = c * x + h * y,
            ny = c * y - h * x,
            vy = s.v + s.yaw * offset,
            vn = nx * s.u + ny * vy
          if (vn >= 0) continue
          const j = (-1.07 * vn) / (1 / car.mass + (ny * offset) ** 2 / car.inertia)
          const friction = clamp(
            (ny * s.u - nx * vy) / (1 / car.mass + (nx * offset) ** 2 / car.inertia),
            -0.48 * j,
            0.48 * j,
          )
          s.u += (nx * j - ny * friction) / car.mass
          s.v += (ny * j + nx * friction) / car.mass
          s.yaw += (offset * (ny * j + nx * friction)) / car.inertia
        }
  }
}
export function tick(s: Car, input: Input, terrain: Terrain | string, assist = sportAssist) {
  const speed = Math.abs(s.u)
  s.surface = typeof terrain === 'string' ? terrain : terrain.at(s)
  const [mu, roll] = surface[s.surface] ?? surface.asphalt
  s.hand = input.hand
  s.handPressure = approach(s.handPressure, input.hand ? 1 : 0, step * (input.hand ? 0.8 : 5))
  s.gas = approach(s.gas, input.gas, step * 7)
  s.brake = approach(s.brake, input.brake, step * 9)

  const reverse = s.u < -0.35 || (!input.hand && s.u < 0.18 && s.brake > 0.09 && s.gas < 0.05)
  const rpm = (i: number) => (speed * car.ratios[i - 1] * car.final * 9.549) / car.wheel
  if (reverse) s.gear = -1
  else {
    s.gear = Math.max(1, s.gear)
    if (rpm(s.gear) > 6630 && s.gear < 6) s.gear++
    else if (s.gear > 1 && rpm(s.gear - 1) < car.downshiftRpm) s.gear--
  }
  s.rpm = Math.max(900, reverse ? speed * 290 : rpm(s.gear))
  const ratio = reverse ? 2.45 : car.ratios[s.gear - 1]
  // Fade the extra pulling power above 100 km/h. Keep reverse and top speed unchanged.
  const boost = reverse ? 0 : clamp((40 - speed) / 12, 0, 1)
  const peakTorque = car.torque + boost * (car.lowSpeedTorque - car.torque)
  const torque = peakTorque * clamp(1 - ((s.rpm - 4100) / 8300) ** 2, 0.45, 1)
  const drive = reverse ? -s.brake * clamp((4.5 - speed) / 2, 0, 1) : s.rpm > 7100 ? 0 : s.gas
  const braking = reverse ? s.gas : s.brake
  const power = (drive * (1 - braking) * ratio * car.final * torque * 0.89) / car.wheel
  const { mass: m, front: a, rear: b } = car
  const grip = lateralGrip(speed, s.handPressure, s.rearSlip)
  for (let j = 0; j < controlsPerTick; j++) {
    const aids = commands(s, input, mu, grip, assist, controlStep)
    s.turn = aids.turn
    s.steer = approach(s.steer, aids.steer, controlStep * 22)
    const cs = Math.cos(s.steer),
      sn = Math.sin(s.steer)
    for (let k = 0; k < substeps; k++) {
      const u = s.u,
        v = s.v,
        w = s.yaw
      const load = clamp((m * (9.81 * b - car.cg * s.ax)) / (a + b), m * 2, m * 8)
      const front = mu * load,
        rear = mu * (m * 9.81 - load)
      const vf = (v + a * w) * cs - u * sn,
        vr = v - b * w
      const af = Math.atan2(vf, Math.max(3.2, Math.abs(u * cs + (v + a * w) * sn))),
        ar = Math.atan2(vr, Math.max(3.2, Math.abs(u)))
      const stop = clamp(u * 4, -1, 1)
      // Send torque the rear tires cannot use to the front axle, keeping
      // room in the friction ellipse for steering.
      const propulsion = clamp(power, -rear * aids.drive, rear * aids.drive)
      const pull = clamp(input.hand ? power : power - propulsion, 0, front * aids.frontDrive)
      const fx = pull - stop * Math.min(front * aids.frontBrake, braking * car.brakes * 0.64)
      const brakeForce = Math.min(braking * car.brakes * 0.36, rear * aids.rearBrake)
      const rx = input.hand ? -stop * rear * aids.handBrake : propulsion - stop * brakeForce
      const fy = grip * lateral(af, front, fx, car.frontStiffness)
      const ry = grip * lateral(ar, rear, rx, car.rearStiffness)
      const frontY = fy * cs + fx * sn
      const ax = (rx + fx * cs - fy * sn - car.drag * u * Math.abs(u)) / m - roll * 9.81 * stop
      const ay = (frontY + ry) / m
      s.yaw += (dt * (a * frontY - b * ry)) / car.inertia
      s.angle += s.yaw * dt
      const co = Math.cos(w * dt),
        si = Math.sin(w * dt)
      s.u = (u + ax * dt) * co + (v + ay * dt) * si
      s.v = -(u + ax * dt) * si + (v + ay * dt) * co
      s.x += (s.u * Math.cos(s.angle) - s.v * Math.sin(s.angle)) * dt
      s.y += (s.u * Math.sin(s.angle) + s.v * Math.cos(s.angle)) * dt
      s.ax += loadResponse * (ax - s.ax)
      s.ay = ay
      s.af = af
      s.ar = ar
      s.load = load
      s.fy = fy
      s.ry = ry
      s.spin += (s.u * dt) / car.wheel
      const moving = Math.min(1, Math.hypot(u, v) / 5)
      s.rearSlip = Math.abs(ar) * moving
      s.slip = Math.max(Math.abs(af) * moving, s.rearSlip)
      if (typeof terrain !== 'string') terrain.collide(s)
    }
  }
}

// The friction ellipse gives both axles more lateral authority without
// changing straight-line acceleration or braking.
function lateral(angle: number, capacity: number, long: number, stiffness: number) {
  const available = Math.sqrt(Math.max(0.01, capacity * capacity - long * long))
  return -available * Math.tanh((stiffness * angle) / available)
}
