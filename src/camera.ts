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
