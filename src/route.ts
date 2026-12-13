import { closest, course, dir, dist, intersects, shift, wrap, type City, type Line, type P } from './geo.ts'

// Virtual node inserted into the chosen street. Never modify the city's graph.
const grid = -Infinity
type Edge = Line & { from: number; to: number }
export type RouteSnapshot = {
  origin: P
  segment: [number, number]
  steps: (number | null)[][]
}
export type Choice = { legs: Edge[]; home: Edge[] }
const bearing = (l: Line) => dir(l.a, l.b)
const length = (l: Line) => dist(l.a, l.b)
const drivable = (prev: Line, next: Line) => Math.abs(wrap(bearing(next) - bearing(prev))) <= 2.42

export class RouteDraft {
  readonly streets: Edge[] = []
  private graph: City['graph']
  private readonly original: City['graph']
  private steps: Edge[][] = []
  private origin?: P
  private choices: Choice[] = []
  private returnPath: Edge[] = []
  constructor(city: City) {
    this.original = this.graph = city.graph
    for (const [from, links] of city.graph)
      for (const [to, l] of links) if (from < to) this.streets.push({ ...l, from, to })
  }
  get start() {
    return this.origin
  }
  get edges() {
    return this.steps.flat()
  }
  get options() {
    return this.choices
  }
  get closing() {
    return this.returnPath
  }
  get closed() {
    return this.steps.at(-1)?.at(-1)?.to === grid
  }
  get result() {
    return this.closed ? course(this.edges, true) : undefined
  }
  get points() {
    return this.origin ? [this.origin, ...this.edges.map((l) => l.b)] : []
  }

  snapshot(): RouteSnapshot {
    if (!this.origin) throw Error('Marca la salida antes de guardar.')
    const [from, to] = this.graph.get(grid)!.keys()
    return {
      origin: { ...this.origin },
      segment: [from, to],
      // One group per click, including the entire automatic return.
      steps: this.steps.map((legs) => legs.map((l) => (l.to === grid ? null : l.to))),
    }
  }

  static restore(city: City, saved: RouteSnapshot) {
    const draft = new RouteDraft(city)
    const [from, to] = saved.segment
    const invalid = () => Error('No se puede reconstruir el trazado con estas calles.')
    if (!city.graph.get(from)?.has(to)) throw invalid()
    draft.split(from, to, saved.origin)
    let at = grid
    const visited = new Set<number>()
    for (const step of saved.steps) {
      if (!step.length || draft.closed) throw invalid()
      const legs: Edge[] = []
      for (const node of step) {
        const next = node ?? grid
        const line = draft.graph.get(at)?.get(next)
        if (!line || visited.has(next) || visited.has(grid)) throw invalid()
        legs.push({ ...line, from: at, to: next })
        visited.add(next)
        at = next
      }
      draft.steps.push(legs)
    }
    draft.refresh()
    if (!draft.closed && !draft.options.length) throw invalid()
    return draft
  }

  // Leave room on both sides of the line for the car and the starting grid.
  nearest(p: P) {
    let best: { edge: Edge; point: P; distance: number } | undefined
    for (const edge of this.streets) {
      const size = length(edge)
      if (size < 12) continue
      const d = bearing(edge)
      const point = closest(p, shift(edge.a, d, 6), shift(edge.b, d, -6))
      const distance = dist(p, point)
      if (!best || distance < best.distance) best = { edge, point, distance }
    }
    return best
  }
  begin(p: P, tolerance: number) {
    if (this.origin) return false
    const hit = this.nearest(p)
    if (!hit || hit.distance > tolerance) return false
    this.split(hit.edge.from, hit.edge.to, hit.point)
    this.refresh()
    if (this.choices.length) return true
    this.clear()
    return false
  }
  private split(from: number, to: number, point: P) {
    const graph = new Map(this.graph)
    graph.set(grid, new Map())
    for (const [id, other] of [
      [from, to],
      [to, from],
    ]) {
      const links = new Map(this.graph.get(id)!)
      const line = links.get(other)!
      links.delete(other)
      links.set(grid, { ...line, b: point })
      graph.set(id, links)
      graph.get(grid)!.set(id, { ...line, a: point, b: line.a })
    }
    this.graph = graph
    this.origin = point
  }
  choose(index: number) {
    const option = this.choices[index]
    if (!option) return
    this.steps.push(option.legs)
    this.refresh()
  }
  close() {
    if (!this.returnPath.length) return
    this.steps.push(this.returnPath)
    this.refresh()
  }
  undo() {
    if (!this.steps.length) return this.clear()
    this.steps.pop()
    this.refresh()
  }
  clear() {
    this.graph = this.original
    this.origin = undefined
    this.steps = []
    this.refresh()
  }
  private refresh() {
    this.choices = []
    this.returnPath = []
    if (!this.origin || this.closed) return
    const route = this.edges
    const at = route.at(-1)?.to ?? grid
    const visited = new Set(route.map((l) => l.to))
    let shortest = Infinity
    for (const [id, line] of this.graph.get(at)!) {
      if (visited.has(id) || (route.length && !drivable(route.at(-1)!, line))) continue
      const legs: Edge[] = [{ ...line, from: at, to: id }]
      // Geometry nodes with no choice are not intersections.
      while (legs.at(-1)!.to !== grid) {
        const last = legs.at(-1)!
        const links = this.graph.get(last.to)!
        if (links.size !== 2) break
        const [to, next] = [...links].find(([to]) => to !== last.from)!
        if (visited.has(to) || !drivable(last, next)) break
        legs.push({ ...next, from: last.to, to })
      }
      const prefix = [...route, ...legs]
      const home = this.findReturn(prefix)
      if (!home) continue
      this.choices.push({ legs, home })
      const finish = [...legs, ...home]
      const distance = finish.reduce((sum, l) => sum + length(l), 0)
      if (route.length && distance < shortest) {
        this.returnPath = finish
        shortest = distance
      }
    }
  }

  // Shortest connected return that leaves the already traced streets alone.
  private findReturn(prefix: Edge[]): Edge[] | undefined {
    const last = prefix.at(-1)!
    const used = new Set(prefix.map((l) => l.to))
    const queue = [{ distance: 0, edge: last, path: [] as Edge[] }]
    const best = new Map<number, number>()
    while (queue.length) {
      queue.sort((a, b) => b.distance - a.distance)
      const { distance, edge, path } = queue.pop()!
      if (edge.to === grid) {
        const all = [...prefix, ...path]
        if (
          all.length >= 4 &&
          drivable(edge, all[0]) &&
          !intersects([all[0].a, ...all.map((l) => l.b)]) &&
          course(all, true).length > 44
        )
          return path
        continue
      }
      if (distance > (best.get(edge.to) ?? Infinity)) continue
      for (const [to, l] of this.graph.get(edge.to)!) {
        if (to === edge.from || used.has(to) || !drivable(edge, l)) continue
        const total = distance + length(l)
        if (total >= (best.get(to) ?? Infinity)) continue
        if (to !== grid) best.set(to, total)
        const next = { ...l, from: edge.to, to }
        queue.push({ distance: total, edge: next, path: [...path, next] })
      }
    }
  }
}
