import { CanvasTexture, Group, Sprite, SpriteMaterial } from 'three'
import { shift } from './geo.ts'
import type { Car } from './physics.ts'

// Reuse a short trail of soft billboards. Leave each puff at the tire's
// contact patch so the trail shows the actual path of the sliding rear axle.
export class TireSmoke extends Group {
  private puffs: { sprite: Sprite; age: number; strength: number }[] = []
  private next = 0
  private delay = 0
  constructor() {
    super()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const ctx = canvas.getContext('2d')!
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    gradient.addColorStop(0, '#fffaf0')
    gradient.addColorStop(0.45, '#fffaf0a0')
    gradient.addColorStop(1, '#fffaf000')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 64, 64)
    const map = new CanvasTexture(canvas)
    for (let i = 0; i < 24; i++) {
      const sprite = new Sprite(new SpriteMaterial({ map, depthWrite: false }))
      sprite.visible = false
      this.add(sprite)
      this.puffs.push({ sprite, age: 0, strength: 0 })
    }
  }
  reset() {
    this.delay = 0
    for (const { sprite } of this.puffs) sprite.visible = false
  }
  update(s: Car, dt: number) {
    this.delay = Math.max(0, this.delay - dt)
    const strength = Math.min(1, (s.rearSlip - 0.16) / 0.32) * Math.min(1, s.u / 10)
    if (s.hand && s.u > 5 && strength > 0 && !this.delay) {
      this.delay = 0.04
      for (const side of [-0.78, 0.78]) {
        const p = shift(s, s.angle, -1.35, side)
        const puff = this.puffs[this.next++ % this.puffs.length]
        puff.age = 0
        puff.strength = strength
        puff.sprite.visible = true
        puff.sprite.position.set(p.x, 0.25, p.y)
      }
    }
    for (const puff of this.puffs) {
      const { sprite, age } = puff
      if (!sprite.visible) continue
      if (age >= 1) {
        sprite.visible = false
        continue
      }
      sprite.position.y = 0.25 + 0.5 * age
      sprite.scale.setScalar(0.8 + 1.8 * age)
      sprite.material.opacity = 0.46 * puff.strength * (1 - age)
      puff.age += dt / 0.48
    }
  }
}
