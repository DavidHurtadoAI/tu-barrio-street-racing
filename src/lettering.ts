import * as T from 'three'
import type { City, Course } from './geo.ts'
import { streetLabels } from './streets.ts'

const font = 'italic 800 72px "Barlow Condensed", sans-serif'
const lettering = (name: string) => name.toUpperCase()

function paint(name: string, width: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = 80
  const ctx = canvas.getContext('2d')!
  ctx.font = font
  ctx.lineWidth = 6
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#222735'
  ctx.fillStyle = '#fff9df'
  const text = lettering(name)
  ctx.strokeText(text, 64, 66, width - 78)
  ctx.fillText(text, 64, 66, width - 78)
  ctx.fillStyle = '#ffcb26'
  ctx.transform(1, 0, -0.24, 1, 0, 0)
  for (let i = 0; i < 3; i++) ctx.fillRect(22 + i * 14, 17, 9, 49)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
}

export function streetPaint(city: City, course: Course) {
  const group = new T.Group()
  const ctx = document.createElement('canvas').getContext('2d')!
  ctx.font = font
  const widths = new Map<string, number>()
  const labels = streetLabels(city, course, (name) => {
    if (!widths.has(name))
      widths.set(name, Math.min(1536, Math.ceil(ctx.measureText(lettering(name)).width) + 78))
    return widths.get(name)! / 80
  })
  const plane = new T.PlaneGeometry(1, 1)
  const paints = new Map<string, T.MeshBasicMaterial>()
  for (const label of labels) {
    if (!paints.has(label.name)) paints.set(label.name, paint(label.name, widths.get(label.name)!))
    const mesh = new T.Mesh(plane, paints.get(label.name))
    mesh.scale.set(label.width, label.height, 1)
    mesh.rotation.set(-Math.PI / 2, -label.angle, 0, 'YXZ')
    mesh.position.set(label.x, 0.038, label.y)
    group.add(mesh)
  }
  return {
    group,
    dispose() {
      plane.dispose()
      for (const m of paints.values()) {
        m.map?.dispose()
        m.dispose()
      }
    },
  }
}
