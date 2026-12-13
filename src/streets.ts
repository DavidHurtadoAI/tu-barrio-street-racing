import { dir, dist, shift, wrap, type City, type Course, type Line, type P } from './geo.ts'

export type StreetLabel = P & { name: string; angle: number; width: number; height: number }

// OSM often splits a straight street into small pieces at crossings. Follow
// the same arm until the next junction, a bend or a change of street name.
function arm(city: City, id: number, next: number, edge: Line) {
  const angle = dir(edge.a, edge.b)
  let length = dist(edge.a, edge.b)
  let width = edge.w
  while (length < 36) {
    const links = city.graph.get(next)
    if (links?.size !== 2) break
    const [to, line] = [...links].find(([to]) => to !== id)!
    if (line.name !== edge.name || Math.abs(wrap(dir(line.a, line.b) - angle)) > 0.1) break
    const distance = dist(line.a, line.b)
    if (distance < 0.01) break
    length += distance
    width = Math.min(width, line.w)
    id = next
    next = to
  }
  return { origin: edge.a, name: edge.name.trim(), angle, length, width }
}

export function streetLabels(city: City, course: Course, measure: (name: string) => number) {
  const labels: StreetLabel[] = []
  const cells = new Map<string, StreetLabel[]>()
  const start = course.path[0]
  function place(origin: P, name: string, direction: number, roadWidth: number, gap: number, length: number) {
    if (!name) return false
    // Keep words upright in the north-up driving camera, also on reverse edges.
    const angle = Math.atan2(Math.sin(2 * direction), Math.cos(2 * direction)) / 2
    const height = Math.min(2.65, roadWidth * 0.34)
    const ideal = Math.min(19, height * measure(name))
    const width = Math.min(ideal, length - gap - 1)
    if (width < Math.min(10, ideal * 0.8)) return false
    const middle = shift(origin, direction, gap + width / 2)
    const offset = roadWidth * 0.25
    const x = Math.floor(middle.x / 40),
      y = Math.floor(middle.y / 40)
    const nearby: StreetLabel[] = []
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = y - 1; j <= y + 1; j++) nearby.push(...(cells.get(i + ',' + j) ?? []))
    // The camera looks north. Trees and facades project onto the southern lane.
    for (const side of [-1, 1]) {
      const p = shift(middle, angle, 0, offset * side)
      if (dist(p, start) < width / 2 + 5) continue
      if (nearby.some((l) => dist(l, p) < (l.name === name ? 26 : (width + l.width) / 2 + 0.5))) continue
      const label = { ...p, name, angle, width, height }
      const key = x + ',' + y
      if (!cells.has(key)) cells.set(key, [])
      cells.get(key)!.push(label)
      labels.push(label)
      return true
    }
    return false
  }
  if (!city.graph.size) return labels
  const grid = city.roads.find(
    (l) => l.name === course.name && dist(l.a, start) + dist(start, l.b) - dist(l.a, l.b) < 0.01,
  )
  if (grid) place(start, course.name, dir(start, course.path[1]), grid.w, 7, dist(start, course.path[1]))
  for (const [id, links] of city.graph) {
    if (links.size < 3) continue
    const arms = [...links].map(([next, edge]) => arm(city, id, next, edge))
    const used = new Set<string>()
    for (const a of arms.sort((a, b) => b.width - a.width || b.length - a.length)) {
      if (used.has(a.name)) continue
      const across = Math.max(...arms.map((b) => b.width * Math.abs(Math.sin(a.angle - b.angle))))
      const gap = Math.max(5, across / 2 + 1.5)
      if (place(a.origin, a.name, a.angle, a.width, gap, a.length)) used.add(a.name)
    }
  }
  return labels
}
