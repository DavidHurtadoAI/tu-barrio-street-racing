export const coupe = {
  mass: 1180,
  inertia: 1250,
  front: 1.19,
  rear: 1.35,
  cg: 0.49,
  wheel: 0.31,
  ratios: [3.54, 2.13, 1.48, 1.14, 0.91, 0.76],
  final: 4.05,
  torque: 315,
  lowSpeedTorque: 530,
  drag: 0.39,
  steer: (61 * Math.PI) / 180,
  downshiftRpm: 5900,
  frontStiffness: 110000, // N/rad per axle
  rearStiffness: 164000,
  brakes: 14500,
}

// The steering aid and tire model share this grip curve. Add lateral
// grip on fast bends, with a lower limit when the handbrake is pulled.
export function lateralGrip(speed: number, handPressure = 0, rearSlip = 0) {
  const ramp = (start: number, end: number) => Math.min(1, Math.max(0, (speed - start) / (end - start)))
  const fast = ramp(14, 25)
  const corner = 3.7 + 2.9 * ramp(8, 15) + 6.4 * fast
  const hand = Math.min(1, handPressure / 0.1)
  const drift = 0.9 + 0.5 * ramp(10, 16) + (1.4 + 0.7 * hand) * fast
  // Blend grip back in as the tires line up, even if the driver has
  // already released the handbrake mid-slide.
  const sliding = Math.max(0, (rearSlip - 0.1) / 0.2)
  const extra = corner + (drift - corner) * Math.min(1, Math.max(hand, sliding))
  return 1 + extra * ramp(4.25, 10)
}
