import type { Car } from './physics.ts'
export class Engine {
  enabled = true
  ctx?: AudioContext
  voices: OscillatorNode[] = []
  volume?: GainNode
  skid?: GainNode
  activate() {
    if (!this.enabled || !window.AudioContext) return
    if (this.ctx) {
      void this.ctx.resume()
      return
    }
    const ctx = (this.ctx = new AudioContext()),
      gain = (this.volume = ctx.createGain()),
      filter = ctx.createBiquadFilter()
    gain.gain.value = 0
    filter.frequency.value = 400
    filter.connect(gain)
    gain.connect(ctx.destination)
    for (const type of ['triangle', 'sawtooth'] as const) {
      const tone = ctx.createOscillator()
      tone.type = type
      tone.connect(filter)
      tone.start()
      this.voices.push(tone)
    }
    const src = ctx.createBufferSource(),
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const hiss = ctx.createBiquadFilter()
    hiss.type = 'bandpass'
    hiss.frequency.value = 1650
    this.skid = ctx.createGain()
    this.skid.gain.value = 0
    src.buffer = noise
    src.loop = true
    src.connect(hiss)
    hiss.connect(this.skid)
    this.skid.connect(ctx.destination)
    src.start()
  }
  update(s?: Car) {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.volume!.gain.setTargetAtTime(s && this.enabled ? 0.026 + 0.063 * s.gas : 0, t, 0.045)
    const scrub = s && this.enabled ? Math.max(0, s.slip - 0.105, s.rearSlip - 0.065) : 0
    this.skid!.gain.setTargetAtTime(Math.min(0.2, scrub * 0.55), t, 0.045)
    if (s) this.voices.forEach((v, i) => v.frequency.setTargetAtTime(s.rpm / (i ? 30 : 60), t, 0.035))
  }
}
