import { mix, shift, type P } from './geo.ts'

// Keep the map north-up. Follow the chassis and the look-ahead separately:
// slowing the entire camera would leave the car behind the edge of the view.
export class DrivingFollow {
  response = 35
  private center: P = { x: 0, y: 0 }
  private offset: P = { x: 0, y: 0 }

  target(car: P & { angle: number; u: number; v: number }, span: number, dt: number, reset = false) {
    const r = this.response / 100
    const limit = 0.32 * span
    const speed = Math.hypot(car.u, car.v)
    const lead = Math.min(0.58, limit / Math.max(1, speed)) * (0.25 + 0.75 * r)
    // At low settings look along the actual path during a slide. At 100%
    // reproduce the original framing and its 8/s exponential response.
    const ahead = shift({ x: 0, y: 0 }, car.angle, car.u * lead, car.v * lead * (1 - 0.4 * r))
    const rate = 2 + 6 * r
    this.center = mix(this.center, car, reset ? 1 : 1 - Math.exp(-8 * dt))
    this.offset = mix(this.offset, ahead, reset ? 1 : 1 - Math.exp(-rate * dt))
    const target = { x: this.center.x + this.offset.x, y: this.center.y + this.offset.y }
    // Keep the car visible on narrow screens, even after a sudden reversal.
    const distance = Math.hypot(target.x - car.x, target.y - car.y)
    return distance > limit ? mix(car, target, limit / distance) : target
  }
}

// Vertical span of the orthographic view, in metres. Manual zoom and
// speed have separate time constants so clicks feel quicker than braking.
export class DrivingZoom {
  level = 0
  private wheelDelta = 0
  private lastWheel = 0
  private manual = 1
  private dynamic = 1
  get canZoomIn() {
    return this.level < 4
  }
  get canZoomOut() {
    return this.level > -10
  }
  adjust(direction: 1 | -1) {
    if (direction > 0 ? this.canZoomIn : this.canZoomOut) this.level += direction
  }
  wheel(delta: number, mode: number, time: number) {
    // Accumulate small trackpad events, but never skip levels on a large wheel tick.
    if (time - this.lastWheel > 180 || delta * this.wheelDelta < 0) this.wheelDelta = 0
    this.lastWheel = time
    this.wheelDelta += delta * (mode === 1 ? 24 : mode === 2 ? 80 : 1)
    if (Math.abs(this.wheelDelta) >= 60) {
      this.adjust(this.wheelDelta < 0 ? 1 : -1)
      this.wheelDelta = 0
    }
  }
  height(speed: number, brake: number, dt: number, reset = false) {
    const base = 1 - this.level * 0.1
    const wide = 1 + 0.39 * Math.tanh(speed / 24) - 0.075 * brake * Math.min(1, speed / 8)
    if (reset) {
      this.manual = base
      this.dynamic = wide
    } else {
      this.manual += (base - this.manual) * (1 - Math.exp(-dt * 12))
      this.dynamic += (wide - this.dynamic) * (1 - Math.exp(-dt * 2.5))
    }
    return 42 * this.manual * this.dynamic
  }
}
