export type P = { x: number; y: number }
export type Tags = Record<string, string>
type Geo = { lat: number; lon: number }
type Element = Geo & { id: number; tags: Tags; nodes: number[]; geometry: Geo[]; type: string }
export type Extract = { elements: Element[]; remark?: string }
export type Line = { a: P; b: P; w: number; kind: string; name: string }
export type Area = { pts: P[]; tags: Tags; id: number }
export type City = {
  roads: Line[]
  walls: Area[]
  parks: Area[]
  trees: P[]
  crossings: P[]
  graph: Map<number, Map<number, Line>>
}
export const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y)
export const dir = (a: P, b: P) => Math.atan2(b.y - a.y, b.x - a.x)
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
export const mix = (a: P, b: P, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
export function shift(p: P, d: number, len: number, side = 0) {
  return { x: p.x + len * Math.cos(d) - side * Math.sin(d), y: p.y + len * Math.sin(d) + side * Math.cos(d) }
}
export function closest(p: P, a: P, b: P) {
  const x = b.x - a.x,
    y = b.y - a.y
  return mix(a, b, Math.min(1, Math.max(0, ((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y || 1))))
}
export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export function blank(): City {
  return { roads: [], parks: [], walls: [], trees: [], crossings: [], graph: new Map() }
}
export function processData(data: Extract, center: Geo, r: number) {
  const city = blank()
  const point = (g: Geo) => ({
    x: (g.lon - center.lon) * 111195 * Math.cos((center.lat * Math.PI) / 180),
    y: (center.lat - g.lat) * 111195,
  })
  const allowed =
    /^(residential|tertiary|secondary|primary|unclassified|living_street|secondary_link|primary_link|tertiary_link)$/
  for (const e of data.elements) {
    const t = e.tags ?? {}
    if (e.type === 'node') {
      ;(t.natural === 'tree' ? city.trees : city.crossings).push(point(e))
      continue
    }
    if (!e.geometry?.length || e.geometry.some((p) => !p)) continue
    const pts = e.geometry.map(point)
    if (
      pts.length > 3 &&
      e.nodes[0] === e.nodes.at(-1) &&
      (t.building || t.leisure || t.landuse || t.natural)
    ) {
      if (t.building !== 'no' && t.building !== 'roof')
        (t.building ? city.walls : city.parks).push({ pts: pts.slice(0, -1), tags: t, id: e.id })
      continue
    }
    if (
      !t.highway ||
      t.tunnel === 'yes' ||
      t.area === 'yes' ||
      !(allowed.test(t.highway) || /^(service|pedestrian|trunk|track)$/.test(t.highway))
    )
      continue
    const w = Math.min(
      22,
      Math.max(
        5,
        parseFloat(t.width) ||
          Number.parseInt(t.lanes) * 3.2 + 1.6 ||
          (/primary|secondary/.test(t.highway) ? 12 : t.highway === 'service' ? 5 : 8),
      ),
    )
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1],
        b = pts[i],
        u = e.nodes[i - 1],
        v = e.nodes[i]
      if (
        dist(a, b) < 0.01 ||
        Math.min(dist(a, { x: 0, y: 0 }), dist(b, { x: 0, y: 0 })) > r * 1.6 ||
        dist(a, b) > r * 4
      )
        continue
      const edge = { a, b, w, kind: t.surface || 'asphalt', name: t.name || '' }
      city.roads.push(edge)
      if (
        !allowed.test(t.highway) ||
        t.bridge === 'yes' ||
        /^(private|no)$/.test(t.motor_vehicle || t.vehicle || t.access) ||
        Math.max(...[a.x, a.y, b.x, b.y].map(Math.abs)) > r - 18
      )
        continue
      for (const id of [u, v]) if (!city.graph.has(id)) city.graph.set(id, new Map())
      city.graph.get(u)!.set(v, edge)
      city.graph.get(v)!.set(u, { ...edge, a: b, b: a })
    }
  }
  return city
}
export type Course = { path: P[]; length: number; turns: number; name: string }
function cross(a: P, b: P, c: P) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
}
export function intersects(p: P[]) {
  for (let i = 1; i < p.length; i++)
    for (let j = i + 2; j < p.length; j++) {
      const a = p[i - 1],
        b = p[i],
        c = p[j - 1],
        d = p[j]
      if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return true
    }
  return false
}
// Round each node only within its roadway. The first point is the grid.
export function course(lines: Line[], fixedGrid = false): Course {
  let best = -Infinity,
    idx = 0,
    turns = 0
  const n = lines.length
  const angles = lines.map((l) => dir(l.a, l.b))
  for (let i = 0; i < n; i++) {
    const l = lines[i],
      score = dist(l.a, l.b) + l.w * 1.6
    if (!fixedGrid && score > best) {
      idx = i
      best = score
    }
    if (Math.abs(wrap(angles[i] - angles[(i + n - 1) % n])) > 0.48) turns++
  }
  const start = lines[idx],
    path = [fixedGrid ? start.a : mix(start.a, start.b, 0.46)]
  // An editor loop starts and ends on the same straight, split at the grid.
  for (let k = 1; k <= (fixedGrid ? n - 1 : n); k++) {
    const prev = lines[(idx + k - 1) % n],
      next = lines[(idx + k) % n],
      p = next.a
    const radius = Math.min(prev.w * 0.72, next.w * 0.72, dist(prev.a, p) * 0.4, dist(p, next.b) * 0.4)
    const a = shift(p, dir(p, prev.a), radius),
      b = shift(p, dir(p, next.b), radius)
    for (let i = 0; i <= 4; i++) {
      const t = i / 4
      path.push(mix(mix(a, p, t), mix(p, b, t), t))
    }
  }
  path.push(path[0])
  return {
    path,
    length: path.slice(1).reduce((sum, p, i) => sum + dist(p, path[i]), 0),
    turns,
    name: start.name,
  }
}
export function generate(city: City, target: number, seed: number) {
  const rng = random(seed),
    g = city.graph
  const hubs = [...g.keys()].filter((i) => g.get(i)!.size >= 2)
  let winner: Line[] | undefined,
    high = -Infinity
  const seen = new Set<string>()
  // Bound work even on dense grids. Randomize branch order, prune using distance home.
  for (let run = 0; run < 160 && hubs.length; run++) {
    const root = hubs[Math.floor(rng() * hubs.length)],
      origin = [...g.get(root)!.values()][0].a
    const visited = new Set([root]),
      lines: Line[] = []
    let budget = 1300
    function visit(u: number, len: number) {
      if (--budget < 0 || lines.length > 420) return
      const opts = [...g.get(u)!]
      for (let i = opts.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1))
        ;[opts[i], opts[j]] = [opts[j], opts[i]]
      }
      for (const [v, e] of opts) {
        if (visited.has(v) && v !== root) continue
        const l = len + dist(e.a, e.b)
        if (l + dist(e.b, origin) > target * 1.55) continue
        const last = lines.at(-1)
        if (last && Math.abs(wrap(dir(last.a, last.b) - dir(e.a, e.b))) > 2.42) continue
        if (v === root) {
          if (
            lines.length < 2 ||
            l < target * 0.48 ||
            Math.abs(wrap(dir(e.a, e.b) - dir(lines[0].a, lines[0].b))) > 2.42
          )
            continue
          const key = [...visited].sort((a, b) => a - b).join(',')
          if (seen.has(key)) continue
          seen.add(key)
          const all = [...lines, e],
            c = course(all)
          const score =
            -Math.abs(c.length / target - 1) * 3 +
            Math.min(10, c.turns) * 0.025 -
            Math.max(0, c.turns - 14) * 0.045 +
            Math.min(110, Math.max(...all.map((x) => dist(x.a, x.b)))) * 0.002 +
            Math.min(10, Math.min(...all.map((x) => x.w))) * 0.02 +
            rng() * 0.16 -
            dist(origin, { x: 0, y: 0 }) * 0.0003
          if (score > high && !intersects([...all.map((x) => x.a), origin])) {
            winner = all
            high = score
          }
        } else {
          visited.add(v)
          lines.push(e)
          visit(v, l)
          lines.pop()
          visited.delete(v)
        }
      }
    }
    visit(root, 0)
  }
  if (!winner) throw Error('Sin circuito cerrado. Amplía la zona o cambia la longitud.')
  return course(winner)
}
export function laboratory() {
  const city = blank(),
    pts: P[] = []
  for (let k = 0; k < 2; k++)
    for (let i = 0; i <= 32; i++)
      pts.push(shift({ x: k ? -160 : 160, y: 0 }, k * Math.PI - Math.PI / 2 + (i * Math.PI) / 32, 55))
  pts.forEach((a, i) =>
    city.roads.push({
      a,
      b: pts[(i + 1) % pts.length],
      w: 14,
      kind: i === 65 ? 'gravel' : 'asphalt',
      name: 'Pista de pruebas',
    }),
  )
  return { city, track: { ...course(city.roads), turns: 2 } }
}
