import { coupe } from './car.ts'
import type { Car, Input } from './physics.ts'
import type { Race } from './race.ts'
import { dist, wrap } from './geo.ts'

export const sportAssist = 0.35

const accessible = {
  turnRate: 10.5,
  returnRate: 17,
  slipStart: 0.087,
  correction: 2.25,
  frontReserve: 0.085,
  driveLimit: 0.845,
  cornerLimit: 0.32,
  handSlip: 0.145,
  handDelay: 0.55,
  driftSustain: 0.54,
}
const sport = {
  turnRate: 11,
  returnRate: 16,
  slipStart: 0.135,
  correction: 1.95,
  frontReserve: 0.108,
  driveLimit: 0.9425,
  cornerLimit: 0.45,
  handSlip: 0.215,
  handDelay: 0.4,
  driftSustain: 0.65,
}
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
  if (bend && s.u > 10 && brake === 0) {
    // Reserve room to release the brakes before turn-in. The envelope is
    // based on v² = vCorner² + 2ad and acts only via the pedals.
    const remaining = bend.distance - progress
    const entry = bend.angle > 1.8 && !bend.sweeping ? 11 : bend.angle > 1.1 ? 12.5 : 14
    const target = Math.sqrt(entry ** 2 + 11 * Math.max(0, remaining - 7 - s.u * 0.28))
    const error = s.u - target
    gas *= 1 - fraction((error + 1.8) / 1.8)
    brake = fraction(error * 0.65)
  }
  // On straight sections gently undo small heading errors after a key tap.
  // No steering through an intersection or against a player input.
  if (turn === 0 && Math.abs(angle) < 0.62 && Math.abs(s.yaw) < 1.65) {
    const ahead = race.line[Math.min(i + 3, race.line.length - 1)]
    const behind = race.line[Math.max(i - 2, 0)]
    if (Math.abs(wrap(ahead.angle - ref.angle)) < 0.1 && Math.abs(wrap(behind.angle - ref.angle)) < 0.1) {
      const offset = (ref.y - s.y) * Math.cos(ref.angle) - (ref.x - s.x) * Math.sin(ref.angle)
      const correction = angle + Math.atan2(offset, Math.max(8, s.u * 0.7)) - 0.09 * s.yaw
      // Lane corrections must never initiate a slide.
      turn = Math.max(-coupe.slideThreshold, Math.min(coupe.slideThreshold, correction * 1.6))
    }
  }
  return { ...input, turn, gas, brake }
}

// Driving aids act through steering, traction and stability control.
export function commands(s: Car, input: Input, mu: number, assist: number) {
  const profile = assist === 1 ? accessible : sport
  const speed = Math.abs(s.u)
  const wheelbase = coupe.front + coupe.rear
  // Catch a short tap. A sustained pull gradually locks the rear axle
  // and leaves countersteering to the driver.
  const handAssist = 1 - fraction((s.handTime - profile.handDelay) / 0.32)
  const rearSlip = Math.atan2(s.v - coupe.rear * s.yaw, Math.max(3.2, speed))
  // Only catch a spin after a sustained pull. Keep the usual throttle
  // and steering control for a short tap or a shallow slide.
  const sideways = s.u < 0 || Math.abs(s.v) > 0.7 * speed
  const spinning = sideways || Math.abs(s.yaw) > 3 || Math.abs(rearSlip) > 0.7
  const catchSpin =
    !input.hand &&
    (s.catchingSpin || (s.handTime > profile.handDelay && spinning)) &&
    (Math.abs(s.yaw) > 0.1 || Math.abs(s.v) > 0.25)
  const release = !input.hand && !catchSpin && rearSlip * s.handSlide < 0 ? Math.abs(s.handSlide) : 0
  const slide = Math.max(s.slide, release)
  const catchHand = input.hand ? handAssist * fraction((Math.abs(rearSlip) - 0.34) / 0.23) : 1
  const handSteer = input.hand ? handAssist * fraction((Math.abs(rearSlip) - 0.39) / 0.36) : 1
  const gripSpeed = catchSpin ? Math.hypot(s.u, s.v) : speed
  const gripBlend = catchHand * fraction((gripSpeed - 5) / 3.5)
  const lateralGrip =
    coupe.lowSpeedGrip + (coupe.lateralGrip - coupe.lowSpeedGrip) * gripBlend + (input.hand ? 0 : s.slide * 3)
  const lateralLimit = 9.81 * mu * lateralGrip
  const gripAngle = Math.atan2(wheelbase * lateralLimit, speed * speed)
  const reserve = profile.frontReserve * Math.min(1, mu, 22 / Math.max(1, speed))
  // At maximum braking a heavily turned tire spends most of its force slowing
  // the car. Avoid commanding so much lock that the nose stops turning.
  const braking = s.u > 0 ? s.brake * fraction(speed / 5) : 0
  const steeringLimit = coupe.steer - 0.265 * fraction((speed - 3) / 5)
  const lock = Math.min(steeringLimit, gripAngle + reserve) * (1 - 0.43 * braking)
  // Follow the rear slip with countersteer. Only intervene more strongly
  // when the tires go beyond the current slide window.
  const slideBlend = input.hand ? 0 : fraction((s.u - 3.5) / 4) * Math.min(1, 22 / Math.max(1, speed))
  const slipStart = profile.slipStart * Math.min(1, 13 / Math.max(1, speed))
  const allowance = 0.04 + (slipStart - 0.04) * slideBlend * Math.abs(input.turn) * (1 - braking) + slide
  const excess = Math.max(0, Math.abs(rearSlip) - allowance)
  const catchSlide = profile.correction * excess + Math.max(0, Math.abs(rearSlip) - 0.215 - slide)
  const correction =
    s.u < 0 ? 0 : handSteer * Math.sign(rearSlip) * (catchSlide + Math.min(Math.abs(rearSlip), slide))
  // While the rear is sliding, leave room for small corrections before
  // applying opposite lock on top of the automatic countersteer.
  const counter = input.turn * s.handSlide < 0 ? fraction(release / 0.09) : 0
  // During a powered start, limit the steering demand as the car picks up
  // speed. The bicycle model gives tan(steer) = wheelbase * yaw rate / speed.
  const launchLock = Math.atan2(wheelbase * coupe.launchYawRate, speed)
  const launching = s.launchTurn * fraction((14 - speed) / 6)
  const availableLock = lock - launching * Math.max(0, lock - launchLock)
  const demand = input.turn * availableLock * (1 - 0.55 * counter)
  const steer = Math.max(-coupe.steer, Math.min(coupe.steer, demand + correction))
  const unwinding = steer * s.steer < 0 || Math.abs(steer) < Math.abs(s.steer)

  // Budget rear contact-patch grip for cornering before the axle breaks away.
  // Keep the reserve while the wheel unwinds or the rear tires are still sliding.
  const corner = fraction(Math.max(Math.abs(demand), Math.abs(s.steer)) / availableLock)
  const activity = Math.max(corner * fraction(speed / 7), fraction(Math.abs(s.ay) / lateralLimit))
  // Give the extra power back progressively as the driver unwinds the wheel.
  const straight = 1 - Math.max(corner, activity, fraction(Math.abs(rearSlip) / 0.1))
  // Allow thrust even at full lock, tapering it as speed or rear slip builds.
  const turnBoost =
    coupe.launchTurnBoost * fraction((6 - speed) / 3) * fraction((0.1 - Math.abs(rearSlip)) / 0.06)
  const launchDrive = Math.max(straight, turnBoost)
  const traction = profile.driveLimit - (profile.driveLimit - profile.cornerLimit) * activity
  const drive = fraction(traction + 0.8 * slide) * (1 - fraction(excess / (0.075 + slide * 0.25)))
  const rearBrake = 0.91 - 0.52 * Math.max(activity, fraction(excess / 0.05))
  const handBrake = 0.999 - 0.7 * handAssist * fraction((Math.abs(rearSlip) - profile.handSlip) / 0.12)
  return {
    catchSpin,
    steer: catchSpin ? 0 : steer,
    rate: unwinding ? profile.returnRate : profile.turnRate,
    drive,
    straight,
    launchDrive,
    rearBrake,
    handBrake,
    lateralGrip,
    release,
    driftSustain: profile.driftSustain,
    slideBlend,
  }
}
