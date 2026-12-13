import * as T from 'three'
import { closest, dir, dist, mix, random, shift, type City, type P, type Course, type Area } from './geo.ts'
import { samplePath } from './race.ts'
import type { Terrain } from './physics.ts'

const tint = new T.Color()
const cube = new T.BoxGeometry().toNonIndexed(),
  round = new T.CylinderGeometry(1, 1, 1, 12).toNonIndexed()
const bush = new T.DodecahedronGeometry(1)
class Batch {
  xyz: number[] = []
  colors: number[] = []
  point(p: P, h: number) {
    this.xyz.push(p.x, h, p.y)
    this.colors.push(tint.r, tint.g, tint.b)
  }
  panel(a: P, b: P, low: number, high: number, col: string) {
    tint.set(col)
    this.point(a, low)
    this.point(a, high)
    this.point(b, low)
    this.point(b, low)
    this.point(a, high)
    this.point(b, high)
  }
  top(pts: P[], h: number, col: string) {
    tint.set(col)
    const tris = T.ShapeUtils.triangulateShape(
      pts.map((p) => new T.Vector2(p.x, p.y)),
      [],
    )
    for (const [a, b, c] of tris) {
      this.point(pts[a], h)
      this.point(pts[c], h)
      this.point(pts[b], h)
    }
  }
  box(p: P, h: number, x: number, y: number, z: number, col: string, r = 0, geo: T.BufferGeometry = cube) {
    const pos = geo.getAttribute('position'),
      c = Math.cos(r),
      s = Math.sin(r)
    tint.set(col)
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) * x,
        v = pos.getZ(i) * z
      this.xyz.push(p.x + c * u - s * v, h + pos.getY(i) * y, p.y + s * u + c * v)
      this.colors.push(tint.r, tint.g, tint.b)
    }
  }
  stripe(p: P, h: number, x: number, z: number, col: string, r: number) {
    const a = shift(p, r, -x / 2, -z / 2),
      b = shift(p, r, x / 2, -z / 2),
      c = shift(p, r, x / 2, z / 2),
      d = shift(p, r, -x / 2, z / 2)
    tint.set(col)
    for (const q of [a, c, b, a, d, c]) this.point(q, h)
  }
  flush(group: T.Group, material: T.Material) {
    if (!this.xyz.length) return
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.computeVertexNormals()
    const mesh = new T.Mesh(g, material)
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    this.xyz = []
    this.colors = []
  }
}
function style(b: Area) {
  const r = random(b.id),
    tags = b.tags
  const palette = ['#edcc9d', '#f1dfbf', '#dca480', '#e2c5a1', '#efb590', '#e0c3a9', '#ede2c9', '#e4bc96']
  const roofs = ['#c67855', '#d78a60', '#edb78b', '#cc704a', '#e1b599', '#dca17b']
  const levels = Math.min(
    11,
    Math.max(
      1,
      parseInt(tags['building:levels']) ||
        Math.round(parseFloat(tags.height) / 3.2) ||
        3 + Math.floor(r() * 5),
    ),
  )
  function colour(tag: string, colors: string[]) {
    return /^#[0-9a-f]{6}$/i.test(tag) ? tag : colors[Math.floor(r() * colors.length)]
  }
  return {
    levels,
    h: levels * 2.35,
    wall: colour(tags['building:colour'], palette),
    roof: colour(tags['roof:colour'], roofs),
    r,
  }
}
function building(dst: Batch, b: Area, terrain: Terrain) {
  const { pts } = b,
    { levels, h, wall, roof, r } = style(b)
  dst.top(pts, h, roof)
  const trim = '#f7e5cd',
    glass = r() > 0.5 ? '#52717b' : '#527c87'
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i],
      q = pts[(i + 1) % pts.length],
      len = dist(p, q)
    if (len < 0.08) continue
    const d = dir(p, q),
      m = mix(p, q, 0.5)
    dst.panel(p, q, -0.2, h, wall)
    dst.stripe(m, h + 0.02, len + 0.09, 0.31, trim, d)
    if (len < 2.1 || !terrain.nearby(m).some((l) => l.w && dist(closest(m, l.a, l.b), m) < l.w / 2 + 7))
      continue
    const n = Math.max(1, Math.floor(len / 3.05))
    const side = terrain
      .nearby(m)
      .filter((l) => l.w)
      .map((l) => closest(m, l.a, l.b))
      .sort((a, b) => dist(m, a) - dist(m, b))[0]
    const sign = Math.sign(Math.sin(dir(m, side) - d)) || 1
    dst.box(m, 2.38, len, 0.16, 0.44, trim, d)
    dst.box(m, h - 0.22, len, 0.22, 0.38, trim, d)
    for (let j = 0; j < n; j++) {
      const center = mix(p, q, (j + 0.5) / n),
        win = (len / n) * 0.47
      const face = (z: number, height: number, width: number, offset: number, color: string) =>
        dst.panel(
          shift(center, d, -width / 2, sign * offset),
          shift(center, d, width / 2, sign * offset),
          z,
          z + height,
          color,
        )
      face(0.05, 2, win * 1.65, 0.03, '#405866')
      face(1.9, 0.35, win * 1.85, 0.1, j % 3 === 0 ? '#ab5840' : '#38625b')
      for (let floor = 1; floor < levels; floor++) {
        const z = floor * 2.35 + 0.46
        face(z, 1.38, win, 0.055, r() > 0.18 ? glass : '#8da7a7')
        face(z - 0.08, 0.13, win + 0.25, 0.095, trim)
        if ((j + floor) % 4 === 0) dst.box(shift(center, d, 0, 0.2 * sign), z, win + 0.42, 0.16, 0.6, trim, d)
      }
    }
  }
  const m = pts.reduce((a, p) => ({ x: a.x + p.x / pts.length, y: a.y + p.y / pts.length }), { x: 0, y: 0 })
  if (pts.every((p) => dist(p, m) < 28) && dist(pts[0], m) > 5) {
    const d = dir(pts[0], pts[1])
    dst.box(m, h + 0.47, 3.8, 0.94, 2.8, wall, d)
    dst.box(m, h + 0.99, 4, 0.12, 3, trim, d)
    dst.box(shift(m, d, 1, 0), h + 1.3, 0.46, 0.74, 0.46, '#bb7956', d)
  }
}
const road = '#5b606b',
  pave = '#d2c8b3',
  white = '#fff7da',
  yellow = '#ffcd25'
export function scenery(
  city: City,
  track: Course,
  terrain: Terrain,
  mat: T.Material,
  cut: T.Material,
  lab: boolean,
) {
  const group = new T.Group(),
    flat = new Batch(),
    high = new Batch()
  flat.stripe({ x: 0, y: 0 }, -0.16, 10000, 10000, lab ? '#abc483' : '#c6c79e', 0)
  for (const p of city.parks) flat.top(p.pts, -0.12, p.tags.natural === 'water' ? '#72c6cd' : '#92bc74')
  const rnd = random(346)
  function tree(p: P) {
    const s = 0.85 + rnd() * 0.6,
      c = ['#639652', '#82ae50', '#508855', '#9ab950', '#74a14b'][Math.floor(rnd() * 5)]
    high.box(p, 1.37, 0.23, 2.74, 0.23, '#785743')
    high.box(p, 3.25 * s, 1.45 * s, 1.89 * s, 1.43 * s, c, rnd() * 6, bush)
    high.box(shift(p, 0, 0.65, 0.6), 3 * s, 1 * s, 1.39 * s, 1 * s, c, rnd() * 4, bush)
  }
  city.trees.forEach(tree)
  for (const l of city.roads) {
    const { a, b, w } = l,
      p = mix(a, b, 0.5),
      d = dir(a, b),
      length = dist(a, b)
    const color = l.kind === 'gravel' ? '#c1986e' : road
    flat.stripe(p, -0.072, length + 0.1, w + 3.9, pave, d)
    flat.stripe(p, 0, length + 0.06, w, color, d)
    for (const end of [a, b]) {
      flat.box(end, -0.11, w / 2 + 1.95, 0.072, w / 2 + 1.95, pave, 0, round)
      flat.box(end, -0.04, w / 2, 0.08, w / 2, color, 0, round)
    }
    for (const side of [-1, 1]) {
      const curb = shift(p, d, 0, side * (w / 2 + 0.1))
      flat.stripe(curb, -0.04, length, 0.21, '#eee0ca', d)
      if (length > 13) flat.stripe(shift(p, d, 0, side * (w / 2 - 0.36)), 0.012, length - 7, 0.11, white, d)
      if (length > 21 && !lab) {
        for (let i = 8; i < length - 5; i += 12) {
          const t = shift(a, d, i, side * (w / 2 + 1.19))
          if (terrain.at(t) === 'sidewalk' && rnd() < 0.7) tree(t)
        }
      }
    }
    if (w > 6)
      for (let i = 4; i < length - 2; i += 6) flat.stripe(shift(a, d, i), 0.013, 2.8, 0.13, '#e8e4d7', d)
    if (flat.xyz.length > 160000) flat.flush(group, mat)
    if (high.xyz.length > 150000) high.flush(group, cut)
  }
  for (const p of city.crossings) {
    const l = terrain.nearby(p).find((l) => l.w > 5 && dist(p, closest(p, l.a, l.b)) < 0.5)
    if (l)
      for (let i = -l.w / 2 + 0.6; i < l.w / 2 - 0.2; i += 0.84)
        flat.stripe(shift(p, dir(l.a, l.b), 0, i), 0.025, 2.85, 0.46, white, dir(l.a, l.b))
  }
  high.flush(group, cut)
  // Keep buildings in spatial batches so the camera can cull whole blocks.
  const blocks = new Map<string, Area[]>()
  for (const b of city.walls) {
    const p = b.pts[0],
      key = Math.floor(p.x / 85) + ',' + Math.floor(p.y / 85)
    if (!blocks.has(key)) blocks.set(key, [])
    blocks.get(key)!.push(b)
  }
  for (const block of blocks.values()) {
    for (const b of block) building(high, b, terrain)
    high.flush(group, cut)
  }
  // Route arrows, roadside markers and start grid
  const pts = samplePath(track.path, 13)
  for (const [i, p] of pts.entries()) {
    const d = p.angle
    for (const s of [-1, 1]) {
      if (i > 0) flat.stripe(shift(p, d, 0, s * 0.39), 0.045, 1.29, 0.29, yellow, d - s * 0.73)
      if (lab && i % 2 === 0) {
        const barrier = shift(p, d, 0, s * 7.5)
        flat.box(barrier, 0.33, 4, 0.65, 0.55, i % 4 ? '#eb7150' : white, d)
      }
    }
  }
  const p = pts[0],
    d = p.angle
  const w = terrain.gridWidth(p),
    n = Math.floor(w / 0.5)
  for (let i = 0; i < n; i++)
    for (let row = 0; row < 3; row++)
      flat.stripe(
        shift(p, d, (row - 1) * 0.5, (i - (n - 1) / 2) * 0.5),
        0.067,
        0.504,
        0.504,
        (i + row) % 2 ? '#242935' : white,
        d,
      )
  for (const side of [-1, 1]) {
    const q = shift(p, d, 0, side * (w / 2 + 0.22))
    flat.box(q, 1.85, 0.092, 3.7, 0.092, '#273543', d)
    flat.box(shift(q, d, 0.48), 2.43, 0.97, 2.55, 0.055, yellow, d)
    for (let i = 0; i < 3; i++) flat.box(shift(q, d, 0.48), 1.32 + i * 0.28, 0.98, 0.14, 0.07, '#202938', d)
    for (let i = 0; i < 8; i++)
      flat.box(shift(q, d, -i * 1.55), 0.32, 1.51, 0.64, 0.44, i % 2 ? white : '#ee5235', d)
    flat.stripe(shift(p, d, -4, side * 1.31), 0.064, 4.9, 0.105, white, d)
  }
  flat.flush(group, mat)
  high.flush(group, cut)
  return group
}
