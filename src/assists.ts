import { coupe } from './car.ts'
import type { Car, Input } from './physics.ts'
import type { Race } from './race.ts'
import { dist, wrap } from './geo.ts'

export const sportAssist = 0.35

const accessible = { turnTime: 0.15, handSlip: 0.42, anticipation: 0.075, pull: 0.55, traction: 0.91 }
const sport = { turnTime: 0.13, handSlip: 0.52, anticipation: 0.05, pull: 0.51, traction: 0.96 }
const fraction = (x: number) => Math.min(1, Math.max(0, x))

// Keep the choice of direction with the driver. This aid is only used on a
// timed course in Accessible mode, never in the handling lab or in Sport.
export function streetAssist(s: Car, input: Input, race: Race): Input {
  if (s.u < 3 || input.hand || dist(s, race.goal) > 31) return input
  const progress = race.progress(s)
  const i = Math.max(0, Math.min(race.line.length - 1, Math.round(progress / 2)))
  const ref = race.line[i]
  const angle = wrap(ref.angle - s.angle)
  if (dist(s, ref) > 7 || Math.abs(angle) > 0.76) return input
  let { gas, brake, turn } = input
  const bend = race.bends.find((b) => b.distance >= progress - 1)
  // Give the pedals back to the driver at the turn cue. Allow 0.16 s for
  // brake release and plan the approach at 5.5 m/s² (v² = vCorner² + 2ad).
  if (bend && brake === 0 && bend.distance - progress > bend.cue) {
    const brakingRoom = Math.max(0, bend.distance - progress - bend.cue - s.u * 0.16)
    const entry = bend.angle > 1.8 && !bend.sweeping ? 11.5 : bend.angle > 1.1 ? 13.5 : 16
    const target = Math.sqrt(entry ** 2 + 11 * brakingRoom)
    const error = s.u - target
    gas *= fraction(-error)
    brake = 0.65 * fraction(error * 0.55)
  }
  // On straight sections gently undo small heading errors after a key tap.
  // No steering through an intersection or against a player input.
  if (turn === 0 && Math.abs(angle) < 0.62 && Math.abs(s.yaw) < 1.65) {
    const ahead = race.line[Math.min(i + 3, race.line.length - 1)]
    const behind = race.line[Math.max(i - 2, 0)]
    if (Math.abs(wrap(ahead.angle - ref.angle)) < 0.1 && Math.abs(wrap(behind.angle - ref.angle)) < 0.1) {
      const offset = (ref.y - s.y) * Math.cos(ref.angle) - (ref.x - s.x) * Math.sin(ref.angle)
      const correction = angle + Math.atan2(offset, Math.max(8, s.u * 0.7)) - 0.09 * s.yaw
      turn = Math.max(-0.45, Math.min(0.45, correction * 1.6))
    }
  }
  return { ...input, turn, gas, brake }
}

// Steering and pedal limits only. Both profiles use the same car and tires.
export function commands(s: Car, input: Input, mu: number, grip: number, assist: number, dt: number) {
  const profile = assist === 1 ? accessible : sport
  const unwinding = input.turn * s.turn < 0 || Math.abs(input.turn) < Math.abs(s.turn)
  const change = dt / (unwinding ? 0.055 : profile.turnTime)
  const turn = s.turn + Math.max(-change, Math.min(change, input.turn - s.turn))
  const speed = Math.abs(s.u)
  const wheelbase = coupe.front + coupe.rear
  // At speed, limit full lock to a radius the tires can follow (a = v² / r).
  // Allow for the extra slip of the softer front tires.
  const limit = 9.81 * mu * grip
  const reserveAngle = 0.028 * mu * Math.min(1, 24 / Math.max(1, speed))
  const lock = Math.min(coupe.steer, Math.atan2(wheelbase * limit, speed * speed) + reserveAngle)
  const corner = Math.max(Math.abs(turn) * fraction(speed / 10), Math.abs(s.ay) / limit)
  const rearSlip = Math.atan2(s.v - coupe.rear * s.yaw, Math.max(3, speed))
  const moving = fraction((s.u - 1) / 4)
  // Give short pulls a clear bite and ease into the sustained slip limit.
  const pressure = s.handPressure * (2 - s.handPressure)
  const allowance = 0.021 + profile.handSlip * pressure * fraction((s.u - 3) / 6) * (1 - 0.15 * s.brake)
  const excess = Math.max(0, Math.abs(rearSlip) - allowance)
  // Keep short taps precise while retaining full lock for sustained turns.
  const brakeReduction = input.hand ? 0.35 : 0.35 - 0.13 * fraction((speed - 5) / 8)
  const demand = turn * (0.17 + 0.83 * turn * turn) * lock * (1 - brakeReduction * s.brake)
  const direction = Math.sign(rearSlip)
  const frontDirection = Math.atan2(s.v + coupe.front * s.yaw, Math.max(3, speed))
  // Anticipate oversteer from the difference between yaw rate and the
  // fastest turn the tires can sustain. Never add lock into the slide.
  const swing = -direction * s.yaw - limit / Math.max(4, speed)
  // With the handbrake, let the rear rotate before applying countersteer.
  const anticipation = input.hand ? profile.anticipation : 0.13
  const correction = fraction((excess + anticipation * Math.max(0, swing)) / 0.085) * moving
  // Ease off countersteer when the car has already started rotating back.
  const slideDamping = s.handPressure > 0 ? 0.12 * fraction((Math.abs(rearSlip) - 0.1) / 0.25) : 0
  const damping = direction * s.yaw > 0 ? 0.16 + slideDamping : 0.08
  const counter = input.hand
    ? frontDirection + direction * (0.12 * excess + 0.08 * swing - 0.058)
    : frontDirection - damping * s.yaw - direction * 0.08
  const corrected = demand + direction * correction * Math.max(0, direction * (counter - demand))
  // Limit scrub on turn-in but let the wheels unwind faster on release.
  const frontSlip = (input.turn === 0 ? 0.3 : 0.135) + (1 - moving) * coupe.steer
  const steer = Math.max(frontDirection - frontSlip, Math.min(frontDirection + frontSlip, corrected))

  // Keep a reserve for turning and reduce torque as the rear starts to slide.
  const atSpeed = fraction((speed - 3) / 4)
  const reserve = fraction(corner) * atSpeed
  // Keep the car pulling away even with the wheels at full lock.
  const launch = (1 - moving) * Math.abs(turn)
  const traction = profile.traction + (sport.traction - profile.traction) * launch
  const drive = traction * (1 - 0.72 * reserve) * (1 - fraction(excess / 0.06))
  // Give steering priority on turn-in and restore front drive as the wheels straighten.
  const frontReserve = Math.max(
    reserve,
    Math.abs(input.turn) * atSpeed,
    fraction(Math.abs(frontDirection) * 2.2) * fraction((s.u - 1.5) / 4),
  )
  // Under throttle, let the front tires pull through a sustained slide.
  // Keep the handbrake effective in a straight line and at walking speed.
  const slide = Math.abs(turn) * fraction((s.u - 5) / 5)
  const frontDrive = input.hand
    ? (0.18 + profile.pull * pressure) * slide
    : traction * (1 - frontReserve) * 0.88
  const rearBrake = 0.88 - 0.52 * reserve
  const frontBrake = 0.94 - 0.72 * fraction((Math.abs(rearSlip) - 0.08) / 0.14)
  const bite = 0.43 + 0.12 * slide
  const handBrake =
    Math.min(6 * s.handPressure, bite + (0.99 - bite) * s.handPressure) * (1 - 0.93 * correction)
  return {
    turn,
    steer: Math.max(-coupe.steer, Math.min(coupe.steer, steer)),
    drive,
    frontDrive,
    frontBrake,
    rearBrake,
    handBrake,
  }
}
