import { dir, dist, mix, shift, wrap, type Course, type P } from './geo.ts'
export type Gate = P & { angle: number }
// Rally scale, from hairpin (1) to gentle bend (6).
export function bendGrade(angle: number) {
  const degrees = (Math.abs(angle) * 180) / Math.PI
  return degrees >= 145
    ? 1
    : degrees >= 105
      ? 2
      : degrees >= 75
        ? 3
        : degrees >= 55
          ? 4
          : degrees >= 42
            ? 5
            : 6
}
export function samplePath(path: P[], spacing: number) {
  const result: Gate[] = []
  let remaining = 0
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i],
      d = dist(a, b)
    if (d < 1e-6) continue
    while (remaining < d) {
      result.push({ ...mix(a, b, remaining / d), angle: dir(a, b) })
      remaining += spacing
    }
    remaining -= d
  }
  return result
}
export class Race {
  gates: Gate[]
  line: Gate[]
  bends: { distance: number; angle: number; sweeping: boolean; cue: number; turn: number }[] = []
  length: number
  next = 1
  time = 0
  split = 0
  laps: number[] = []
  constructor(course: Course) {
    this.length = course.length
    const pts = (this.line = samplePath(course.path, 2))
    for (let i = 3; i < pts.length - 3; i++) {
      const a = wrap(pts[i + 3].angle - pts[i - 3].angle)
      if (Math.abs(a) > 0.63 && i * 2 - (this.bends.at(-1)?.distance ?? -100) > 14) {
        const approach = pts[Math.max(0, i - 8)]
        const lead = wrap(pts[i - 3].angle - approach.angle) * Math.sign(a)
        const sweeping = lead > 0.25 && lead < 0.65
        const exit = pts[Math.min(i + (sweeping ? 8 : 6), pts.length - 1)]
        const angle = Math.abs(wrap(exit.angle - (sweeping ? approach : pts[i - 3]).angle))
        this.bends.push({
          distance: i * 2 + 3,
          angle,
          sweeping,
          cue: 7,
          turn: Math.sign(a),
        })
      }
    }
    this.gates = samplePath(course.path, course.length / Math.ceil(course.length / 22))
    if (dist(this.gates.at(-1)!, this.gates[0]) < 1) this.gates.pop()
  }
  get goal() {
    return this.gates[this.next]
  }
  get reset() {
    return this.gates[this.next === 0 ? this.gates.length - 1 : this.next - 1]
  }
  get best() {
    return Math.min(...this.laps)
  }
  progress(p: P) {
    // Measure along the curve between the two relevant checkpoints. The
    // distance to the next gate alone can increase inside a hairpin.
    const spacing = this.length / this.gates.length
    const end = (this.next || this.gates.length) * spacing
    let best = Infinity,
      progress = end - spacing
    for (
      let i = Math.max(0, Math.floor((end - spacing - 5) / 2));
      i < this.line.length && 2 * i <= end + 4;
      i++
    ) {
      const q = this.line[i],
        d = dist(p, q)
      if (d >= best) continue
      best = d
      const projection = (p.x - q.x) * Math.cos(q.angle) + (p.y - q.y) * Math.sin(q.angle)
      progress = 2 * i + Math.min(2, Math.max(-2, projection))
    }
    return progress
  }
  upcoming(p: P, assisted = false, anotherLap = false) {
    if (dist(this.goal, p) > 30) return
    const progress = this.progress(p)
    const next = this.bends.find((b) => b.distance > progress + 1)
    const bend = next ?? (anotherLap ? this.bends[0] : undefined)
    if (!bend) return
    const remaining = bend.distance - progress + (next ? 0 : this.length)
    return {
      turn: bend.turn,
      grade: bendGrade(bend.angle),
      meters: Math.round(remaining),
      now: assisted && remaining <= bend.cue,
    }
  }
  advance(a: P, b: P, dt: number) {
    this.time += dt
    const p = this.goal
    const dot = (q: P) => (q.x - p.x) * Math.cos(p.angle) + (q.y - p.y) * Math.sin(p.angle)
    if (dot(a) >= 0 || dot(b) < 0 || dist(p, b) > 9) return false
    if (this.next === 0) {
      this.laps.push(this.time - this.split)
      this.split = this.time
    }
    this.next = (this.next + 1) % this.gates.length
    return this.next === 1
  }
}
export function starting(course: Course) {
  const angle = dir(course.path[0], course.path[1])
  return { ...shift(course.path[0], angle, -4), angle }
}
