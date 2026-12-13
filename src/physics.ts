import { coupe as car } from './car.ts'
import { closest, dir, dist, shift, type City, type Course, type Line, type P } from './geo.ts'
import { samplePath } from './race.ts'
import { commands, sportAssist } from './assists.ts'
export const step = 1 / 60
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
    handTime: 0,
    catchingSpin: false,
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
    slide: 0,
    handSlide: 0,
    launching: false,
    launchTurn: 0,
    recovery: 0,
    entrySpeed: 0,
    surface: 'asphalt',
    spin: 0,
  }
}
export type Car = ReturnType<typeof spawn>
const surface: Record<string, [number, number]> = {
  asphalt: [1.08, 0.015],
  grass: [0.99, 0.024],
  gravel: [1.03, 0.02],
  dirt: [1.01, 0.022],
  paving_stones: [1.035, 0.019],
  sidewalk: [1.05, 0.018],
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
// A tap turns on grip. Sustained steering opens up the soft part of the
// rear tire curve once the car is actually rotating into the corner.
function slideWindow(s: Car, input: Input) {
  if (input.hand) return 0
  const steering = clamp((Math.abs(input.turn) - car.slideThreshold) / (1 - car.slideThreshold), 0, 1)
  const cornering = s.yaw * Math.sign(input.turn) * s.u
  const rotation = clamp((cornering - 14) / 8, 0, 1)
  const speedFactor = clamp((s.u - 7.1) / 3, 0, 1) * Math.min(1, 10 / Math.max(1, s.u))
  const power = (car.slideCoast + car.slidePower * s.gas) * (1 - Math.max(input.brake, s.brake))
  const target = power * steering * rotation * speedFactor
  return approach(s.slide, target, step * (target > s.slide ? car.slideBuild : car.slideRecovery))
}

export function tick(s: Car, input: Input, terrain: Terrain | string, assist = sportAssist) {
  const speed = Math.abs(s.u)
  s.hand = input.hand
  if (input.hand) s.handTime += step
  s.surface = typeof terrain === 'string' ? terrain : terrain.at(s)
  const [mu, roll] = surface[s.surface] ?? surface.asphalt
  // Build reserve under cornering load and release it as the tires straighten.
  const loaded = s.u > 5 && (Math.abs(s.ay) > 10 || input.hand || input.brake > 0.2)
  const pace = Math.hypot(s.u, s.v)
  if (!s.recovery || pace > s.entrySpeed) s.entrySpeed = pace
  s.recovery = s.u < 1 ? 0 : approach(s.recovery, loaded ? 1 : 0, step * (loaded ? 5 : 1))
  const resume = s.recovery * input.gas * (1 - input.brake)
  // Only arm near rest. Slowing down for a corner must not trigger another launch.
  s.launching =
    (pace < 1 || s.launching) &&
    pace < 14 &&
    s.u >= 0 &&
    s.gear === 1 &&
    input.gas > 0 &&
    !input.hand &&
    !input.brake &&
    !s.brake
  // Keep the launch steering aid out of the first corner after a straight start.
  const turningStart = s.launching && (pace < 3 || s.launchTurn > 0)
  s.launchTurn =
    Math.abs(input.turn) <= 0.1 || input.hand
      ? 0
      : approach(s.launchTurn, turningStart ? input.gas : 0, step * (turningStart ? 6 : 2))
  const aids = commands(s, input, mu, assist)
  if (!input.hand) s.handTime = 0
  s.catchingSpin = aids.catchSpin
  if (s.catchingSpin) s.handSlide = 0
  s.slide = s.catchingSpin ? 0 : slideWindow(s, input)
  s.steer = approach(s.steer, aids.steer, step * aids.rate)
  // Fade before the first upshift and reserve grip for steering.
  const launch = s.launching ? input.gas * aids.launchDrive * clamp((14 - pace) / 8, 0, 1) : 0
  const pickup = input.gas > s.gas ? 0.2 * launch : 0
  s.gas = approach(s.gas, input.gas, 0.085 + 0.12 * resume + pickup)
  s.brake = approach(s.brake, input.brake, 0.085 + 0.16 * resume)
  const reverse = s.u < -0.35 || (s.u < 0.18 && s.brake > 0.09 && s.gas < 0.05)
  const rpm = (i: number) => (speed * car.ratios[i - 1] * car.final * 9.549) / car.wheel
  const previousGear = s.gear
  if (reverse) s.gear = -1
  else {
    s.gear = Math.max(1, s.gear)
    if (rpm(s.gear) > 6630 && s.gear < 6) s.gear++
    else if (s.gear > 1 && rpm(s.gear - 1) < car.downshiftRpm) s.gear--
  }
  // Clutch slip lets the engine shed revs more slowly than the tires under
  // braking. Always match an upshift and disengage the reserve near rest.
  const linked = reverse ? speed * 290 : rpm(s.gear)
  const hold = !reverse && s.gear <= previousGear && s.recovery > 0
  const rolling = Math.min(s.rpm - 1800 * step, 900 + 800 * speed)
  s.rpm = Math.max(900, linked, hold ? rolling : 0)
  const ratio = reverse ? 2.45 : car.ratios[s.gear - 1]
  const torque = car.torque * clamp(1 - ((s.rpm - 4100) / 8300) ** 2, 0.45, 1)
  const drive = reverse ? -s.brake * clamp((4.5 - speed) / 2, 0, 1) : s.rpm > 7100 ? 0 : s.gas
  const braking = reverse ? s.gas : s.brake
  // Extend the traction ellipse only for forward drive, keeping the original
  // braking distances and accounting for the grip used up by acceleration.
  const forward = reverse || input.hand ? 0 : 1 - braking
  // Taper the extra thrust as we regain entry speed. Wait for straighter
  // wheels on slow hairpins so the extra power does not widen the line.
  const lost = clamp((s.entrySpeed - pace) / 2, 0, 1)
  const available = Math.max(aids.straight, 0.7 * clamp((speed - 8.5) / 3.5, 0, 1))
  const exit = car.exitBoost * resume * lost * available
  const boost =
    (car.accelerationBoost * aids.straight + exit) * forward * clamp((45 - speed) / 12, 0, 1) +
    car.launchBoost * launch
  const slide = Math.max(s.slide, aids.release)
  const traction = 1 + 2.7 * slide * clamp((17 - speed) / 4, 0, 1)
  const driveGrip = 1 + (car.driveGrip - 1 + 1.65 * s.slide) * forward + boost * traction
  const power = (drive * ratio * car.final * torque * (1 + boost) * 0.89) / car.wheel
  const { mass: m, front: a, rear: b } = car
  const maxMoment = mu * m * 9.81 * car.lateralGrip * (a + b) * 0.5
  // Local substeps keep lateral forces and impacts stable near rest and at speed.
  const steps = speed > 29 ? 4 : 2,
    dt = step / steps
  for (let k = 0; k < steps; k++) {
    const u = s.u,
      v = s.v,
      w = s.yaw
    const load = clamp((m * (9.81 * b - car.cg * s.ax)) / (a + b), m * 2, m * 8)
    const front = mu * load,
      rear = mu * (m * 9.81 - load)
    const cs = Math.cos(s.steer),
      sn = Math.sin(s.steer)
    const vf = (v + a * w) * cs - u * sn,
      vr = v - b * w
    const af = Math.atan2(vf, Math.max(3.2, Math.abs(u * cs + (v + a * w) * sn))),
      ar = Math.atan2(vr, Math.max(3.2, Math.abs(u)))
    const stop = clamp(u * 4, -1, 1)
    const fx = -stop * Math.min(front * 0.91, braking * car.brakes * 0.64)
    const propulsion = clamp(power, -rear * aids.drive, rear * aids.drive * driveGrip)
    const brakeForce = Math.min(braking * car.brakes * 0.36, rear * aids.rearBrake)
    const rx = input.hand ? -stop * rear * aids.handBrake : propulsion - stop * brakeForce
    const lateral = (angle: number, capacity: number, long: number, stiff: number) => {
      const lim = Math.sqrt(Math.max(0.01, capacity * capacity - long * long))
      return (
        -aids.lateralGrip *
        lim *
        Math.tanh((stiff * angle) / lim) *
        (1 - 0.16 * Math.min(1, Math.max(0, Math.abs(angle) - 0.17) * 2))
      )
    }
    // Keep a small restoring force inside the slide window, then progressively
    // recover normal stiffness.
    const deflection = ar - clamp(ar, -slide, slide) * 0.94
    const flex = clamp(deflection, -0.115, 0.115) * aids.slideBlend
    const effectiveSlip = deflection - flex * (1 - car.slideStiffness / car.rearStiffness)
    const rearDemand = rx > 0 ? rx / driveGrip : rx
    const fy = lateral(af, front, fx, 74000),
      ry = lateral(effectiveSlip, rear, rearDemand, car.rearStiffness) * (input.hand ? 1 : car.rearGripBias)
    const frontY = fy * cs + fx * sn
    const ax = (rx + fx * cs - fy * sn - car.drag * u * Math.abs(u)) / m - roll * 9.81 * stop
    const ay = (frontY + ry) / m
    const tireMoment = a * frontY - b * ry
    // On release the stability control counters the spin with a limited
    // moment. The car keeps sliding and settles at its current heading.
    const stabilizer = s.catchingSpin
      ? clamp(-car.inertia * 30 * w - tireMoment, -maxMoment, maxMoment)
      : 0
    s.yaw += (dt * (tireMoment + stabilizer)) / car.inertia
    s.angle += s.yaw * dt
    const co = Math.cos(w * dt),
      si = Math.sin(w * dt)
    s.u = (u + ax * dt) * co + (v + ay * dt) * si
    s.v = -(u + ax * dt) * si + (v + ay * dt) * co
    s.x += (s.u * Math.cos(s.angle) - s.v * Math.sin(s.angle)) * dt
    s.y += (s.u * Math.sin(s.angle) + s.v * Math.cos(s.angle)) * dt
    s.ax += 0.15 * (ax - s.ax)
    s.ay = ay
    s.af = af
    s.ar = ar
    s.load = load
    s.fy = fy
    s.ry = ry
    s.spin += (s.u * dt) / car.wheel
    const moving = Math.min(1, pace / 5)
    s.rearSlip = Math.abs(ar) * moving
    s.slip = Math.max(Math.abs(af) * moving, s.rearSlip, input.hand ? 0.4 * moving : 0)
    if (typeof terrain !== 'string') terrain.collide(s)
  }
  s.handSlide = handbrakeSlide(s, input, aids.driftSustain)
}

function handbrakeSlide(s: Car, input: Input, driftSustain: number) {
  if (input.hand) return clamp(-s.ar, -0.44, 0.44) * clamp((s.u - 3) / 8, 0, 1)
  if (!s.handSlide || s.u < 4 || s.ar * s.handSlide >= 0) return 0

  // Throttle sustains an existing slide, never creates one. Recover large
  // angles first so a long pull cannot keep the car sideways under power.
  const steering = input.turn * Math.sign(s.handSlide)
  const speed = clamp((s.u - 5) / 5, 0, 1) * clamp((35 - s.u) / 12, 0, 1)
  const balance = clamp((0.38 - Math.abs(s.handSlide)) / 0.12, 0, 1)
  const sustain = input.gas * (1 - input.brake) * speed * balance
  const recovery = 1 - sustain * (driftSustain + 0.15 * steering)
  return approach(s.handSlide, 0, step * (recovery + 0.95 * Math.max(0, -steering)))
}
