// Exact critically damped response over a render frame. These angles only
// move the body mesh, never the wheel contact points or the car's heading.
class Spring {
  angle = 0
  velocity = 0
  follow(target: number, dt: number) {
    const rate = 18
    const decay = Math.exp(-rate * dt)
    const offset = this.angle - target
    const impulse = this.velocity + rate * offset
    this.angle = target + (offset + impulse * dt) * decay
    this.velocity = (this.velocity - rate * impulse * dt) * decay
    return this.angle
  }
}

export class Suspension {
  private roll = new Spring()
  private pitch = new Spring()
  update(ax: number, ay: number, dt: number) {
    // Local +X is forward and +Z is right. Lean outwards and limit travel
    // progressively even when steering at the lateral grip limit.
    return {
      roll: this.roll.follow(-0.085 * Math.tanh(ay / 25), dt),
      pitch: this.pitch.follow(0.04 * Math.tanh(ax / 12), dt),
    }
  }
}
