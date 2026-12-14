import * as T from 'three'
import { mix, shift, type City, type Course, type P } from './geo.ts'
import type { Car, Terrain } from './physics.ts'
import { scenery } from './scenery.ts'
import type { Gate } from './race.ts'
import { DrivingZoom } from './camera.ts'
import { Suspension } from './suspension.ts'
import { TireSmoke } from './smoke.ts'
import { streetPaint } from './lettering.ts'
function model() {
  const car = new T.Group(),
    body = new T.Group(),
    tires: T.Group[] = []
  car.add(body)
  const red = '#ff341b',
    dark = '#202735',
    glass = '#263f51',
    light = '#fff9c9'
  const paint = (color: string) =>
    new T.MeshStandardMaterial({ color, roughness: 0.48, flatShading: true, side: T.DoubleSide })
  function part(parent: T.Group, geometry: T.BufferGeometry, x: number, y: number, z: number, col: string) {
    const mesh = new T.Mesh(geometry, paint(col))
    mesh.position.set(x, y, z)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  function box(x: number, y: number, z: number, w: number, h: number, l: number, c: string) {
    return part(body, new T.BoxGeometry(w, h, l), x, y, z, c)
  }
  // Each cross section has a shoulder and a narrower top edge.
  function shell(rows: number[][], color: string) {
    const geo = new T.BufferGeometry(),
      pts: number[] = [],
      tri: number[] = []
    rows.forEach(([x, y, w], i) => {
      pts.push(x, y, -w, x, y, w)
      if (i) {
        const k = i * 2
        tri.push(k - 2, k - 1, k, k, k - 1, k + 1)
      }
    })
    geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
    geo.setIndex(tri)
    geo.computeVertexNormals()
    part(body, geo, 0, 0, 0, color)
    for (const s of [-1, 1]) {
      const g = new T.BufferGeometry()
      g.setAttribute(
        'position',
        new T.Float32BufferAttribute(rows.map(([x, y, w]) => [x, y, s * w]).flat(), 3),
      )
      g.setIndex(rows.slice(2).flatMap((_, i) => [0, i + 1, i + 2]))
      g.computeVertexNormals()
      part(body, g, 0, 0, 0, color)
    }
  }
  box(0, 0.35, 0, 4.14, 0.36, 1.79, dark)
  shell(
    [
      [-2.08, 0.32, 0.88],
      [-2.1, 0.78, 0.9],
      [-1.85, 0.89, 0.93],
      [-1.23, 0.9, 0.965],
      [0.96, 0.81, 0.94],
      [1.84, 0.72, 0.92],
      [2.12, 0.53, 0.88],
      [2.1, 0.29, 0.88],
    ],
    red,
  )
  shell(
    [
      [-1.51, 0.85, 0.82],
      [-0.71, 1.38, 0.68],
      [0.24, 1.38, 0.67],
      [1.02, 0.785, 0.83],
    ],
    glass,
  )
  box(-0.23, 1.395, 0, 1.1, 0.075, 1.37, red)
  box(-2.1, 0.55, 0, 0.045, 0.29, 1.78, dark)
  box(-2.13, 0.53, 0, 0.018, 0.16, 0.48, '#ffcc43')
  box(2.12, 0.4, 0, 0.03, 0.19, 0.95, dark)
  box(-1.97, 1.06, 0, 0.28, 0.075, 1.94, dark)
  for (const s of [-1, 1]) {
    box(-1.94, 0.95, s * 0.65, 0.1, 0.23, 0.055, dark)
    box(-2.133, 0.65, s * 0.63, 0.04, 0.13, 0.43, '#ff180a')
    box(2.04, 0.617, s * 0.617, 0.12, 0.12, 0.44, light).rotation.z = -0.42
    box(-0.45, 1.123, s * 0.755, 0.082, 0.55, 0.067, dark).rotation.x = -s * 0.27
    box(-1.1, 1.14, s * 0.76, 0.13, 1.03, 0.095, red).rotation.z = -0.99
    box(0.61, 1.1, s * 0.738, 0.075, 0.965, 0.08, red).rotation.z = 0.914
    box(0.52, 0.9, s * 0.977, 0.21, 0.115, 0.22, dark)
    box(0, 0.295, s * 0.906, 1.8, 0.115, 0.085, dark)
    box(-0.26, 0.74, s * 0.948, 0.23, 0.045, 0.02, dark)
    for (const x of [-1.34, 1.21]) {
      const pivot = new T.Group()
      pivot.position.set(x, 0.346, s * 0.88)
      car.add(pivot)
      tires.push(pivot)
      const roller = new T.Group()
      pivot.add(roller)
      part(roller, new T.CylinderGeometry(0.343, 0.343, 0.27, 20), 0, 0, 0, '#1c1c25').rotation.x =
        Math.PI / 2
      part(roller, new T.CylinderGeometry(0.222, 0.222, 0.28, 14), 0, 0, 0, '#89949c').rotation.x =
        Math.PI / 2
      for (let j = 0; j < 3; j++)
        part(roller, new T.BoxGeometry(0.37, 0.055, 0.29), 0, 0, 0, dark).rotation.z = (j * Math.PI) / 3
    }
    for (const x of [-1.39, 0.02, 1.47])
      box(
        x,
        x < 0 ? 0.91 : x < 1 ? 1.438 : 0.775,
        s * 0.171,
        x < 0 ? 0.66 : x < 1 ? 1.06 : 0.93,
        0.016,
        0.176,
        '#ffeed8',
      ).rotation.z = x < 1 ? 0 : -0.084
  }
  const shadow = part(car, new T.CircleGeometry(1, 28), 0, 0.085, 0, '#171624')
  shadow.rotation.x = -Math.PI / 2
  shadow.scale.set(2.4, 1.16, 1)
  shadow.material.transparent = true
  shadow.material.opacity = 0.42
  shadow.castShadow = false
  return { car, tires, body }
}
export class Renderer {
  gl = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  scene = new T.Scene()
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 4800)
  sun = new T.DirectionalLight('#fff0d4', 2.24)
  vehicle = model()
  city = new T.Group()
  streets?: ReturnType<typeof streetPaint>
  mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  cut = this.mat.clone()
  focus = new T.Vector3()
  target = new T.Vector2()
  tilt = new T.Vector2()
  zoom = new DrivingZoom()
  suspension = new Suspension()
  smoke = new TireSmoke()
  mode = ''
  rubber = new T.InstancedMesh(
    new T.BoxGeometry(1, 0.008, 0.18),
    new T.MeshBasicMaterial({ color: '#37343a', transparent: true, opacity: 0.56 }),
    400,
  )
  markIndex = 0
  lastSlip?: Car
  marker = new T.Mesh(
    new T.RingGeometry(1.05, 1.25, 28),
    new T.MeshBasicMaterial({ color: 0xffd21a, transparent: true, opacity: 0.84, side: T.DoubleSide }),
  )
  constructor() {
    document.querySelector('#stage')!.append(this.gl.domElement)
    this.gl.shadowMap.enabled = true
    this.gl.shadowMap.type = T.PCFSoftShadowMap
    this.gl.setClearColor('#cdd3ad')
    this.scene.add(
      new T.HemisphereLight('#fff9ec', '#decadc', 1.76),
      this.sun,
      this.sun.target,
      this.vehicle.car,
      this.smoke,
      this.marker,
    )
    this.rubber.frustumCulled = false
    this.rubber.count = 0
    this.scene.add(this.rubber)
    this.marker.rotation.x = -Math.PI / 2
    this.sun.castShadow = true
    Object.assign(this.sun.shadow.camera, { left: -50, right: 50, top: 50, bottom: -50, near: 0.1, far: 180 })
    this.sun.shadow.camera.updateProjectionMatrix()
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.bias = -0.00032
    this.sun.shadow.normalBias = 0.026
    this.cut.onBeforeCompile = (shader) => {
      shader.uniforms.focus = { value: this.focus }
      shader.uniforms.tilt = { value: this.tilt }
      shader.vertexShader =
        'varying vec3 worldPos;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nworldPos=position;')
      shader.fragmentShader =
        'varying vec3 worldPos; uniform vec3 focus; uniform vec2 tilt;\n' +
        shader.fragmentShader.replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
    float radius=length(worldPos.xz-focus.xz-tilt*worldPos.y);
    float fade=smoothstep(focus.y,focus.y+2.6,radius);
    if(worldPos.y>1.3 && fade<fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837)))))discard;`,
        )
    }
    this.resize()
    window.addEventListener('resize', () => this.resize())
  }
  resize() {
    this.gl.setPixelRatio(Math.min(1.5, devicePixelRatio))
    this.gl.setSize(innerWidth, innerHeight)
  }
  resetVehicleEffects() {
    this.suspension = new Suspension()
    this.smoke.reset()
    this.lastSlip = undefined
  }
  clearMarks() {
    this.resetVehicleEffects()
    this.rubber.count = 0
    this.markIndex = 0
  }
  marks(s: Car) {
    if (s.rearSlip < 0.115) {
      this.lastSlip = undefined
      return
    }
    const prev = this.lastSlip
    this.lastSlip = s
    if (!prev || Math.hypot(s.x - prev.x, s.y - prev.y) > 3) return
    for (const side of [-0.78, 0.78]) {
      const a = shift(prev, prev.angle, -1.34, side),
        b = shift(s, s.angle, -1.34, side)
      const obj = new T.Object3D()
      obj.position.set((a.x + b.x) / 2, 0.072, (a.y + b.y) / 2)
      obj.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x)
      obj.scale.x = Math.hypot(b.x - a.x, b.y - a.y) + 0.018
      obj.scale.z = Math.min(1, Math.max(s.rearSlip, s.slip * 0.5) / 0.18)
      obj.updateMatrix()
      this.rubber.setMatrixAt(this.markIndex++ % 400, obj.matrix)
      this.rubber.count = Math.min(this.markIndex, 400)
    }
    this.rubber.instanceMatrix.needsUpdate = true
  }
  load(city: City, track: Course, terrain: Terrain, lab: boolean) {
    if (this.streets) {
      this.scene.remove(this.streets.group)
      this.streets.dispose()
    }
    this.streets = lab ? undefined : streetPaint(city, track)
    if (this.streets) this.scene.add(this.streets.group)
    this.scene.remove(this.city)
    this.city.traverse((o) => {
      if (o instanceof T.Mesh) o.geometry.dispose()
    })
    this.city = scenery(city, track, terrain, this.mat, this.cut, lab)
    this.scene.add(this.city)
    this.mode = ''
  }
  draw(s: Car, mode: string, goal: Gate, path: P[], dt: number) {
    if (this.streets) this.streets.group.visible = mode === 'drive'
    const menu = mode === 'home',
      all = mode === 'overview'
    const { car, body, tires } = this.vehicle
    car.position.set(s.x, 0.035, s.y)
    car.rotation.y = -s.angle
    const { pitch, roll } = this.suspension.update(s.ax, s.ay, dt)
    body.rotation.z = pitch
    body.rotation.x = roll
    tires.forEach((t, i) => {
      t.rotation.y = i % 2 ? -s.steer : 0
      t.children[0].rotation.z = -s.spin
    })
    const aspect = innerWidth / innerHeight
    const beta = menu ? s.angle + 0.93 : 0,
      angle = ((menu ? 47 : all ? 18 : 30) * Math.PI) / 180
    let height: number, p: P
    if (menu) {
      height = Math.max(11, 18 / aspect)
      p = shift(s, beta, -height * aspect * 0.177, (-height * 0.035) / Math.cos(angle))
      if (aspect <= 1) {
        const compact = innerHeight < 780
        p = shift(s, beta, compact ? -height * aspect * 0.22 : 0, -height * (compact ? 0.24 : 0.36))
      }
    } else if (all) {
      const xs = path.map((a) => a.x),
        ys = path.map((a) => a.y)
      const a = { x: Math.min(...xs), y: Math.min(...ys) },
        b = { x: Math.max(...xs), y: Math.max(...ys) }
      p = mix(a, b, 0.5)
      height = Math.max(b.y - a.y, (b.x - a.x) / aspect) * 1.32
    } else {
      const speed = Math.hypot(s.u, s.v)
      const braking = Math.max(s.u > 0 ? s.brake : 0, s.hand ? 0.7 : 0)
      height = this.zoom.height(speed, braking, dt, this.mode !== mode)
      // Limit look-ahead at high speed, especially on narrow screens at full zoom.
      const lead = Math.min(0.58, (0.32 * height * Math.min(1, aspect)) / Math.max(1, speed))
      p = shift(s, s.angle, s.u * lead, s.v * lead * 0.6)
    }
    const factor = this.mode !== mode ? 1 : 1 - Math.exp(-dt * 8)
    this.target.lerp(new T.Vector2(p.x, p.y), factor)
    this.mode = mode
    const { x, y } = this.target,
      c = this.camera
    const sx = -Math.sin(beta),
      sy = Math.cos(beta)
    const distance = all ? 2300 : 150
    c.position.set(
      x + sx * Math.sin(angle) * distance,
      Math.cos(angle) * distance,
      y + sy * Math.sin(angle) * distance,
    )
    c.lookAt(x, 0, y)
    c.top = height / 2
    c.bottom = -c.top
    c.right = c.top * aspect
    c.left = -c.right
    c.updateProjectionMatrix()
    this.focus.set(s.x, all ? -10 : menu ? 3.3 : 5.7, s.y)
    this.tilt.set(sx * Math.tan(angle), sy * Math.tan(angle))
    this.marker.visible = !menu && !all
    this.marker.position.set(goal.x, 0.11, goal.y)
    if (mode === 'drive') {
      this.marks(s)
      this.smoke.update(s, dt)
    }
    this.sun.position.set(x - 36, 83, y - 23)
    this.sun.target.position.set(x, 0, y)
    this.sun.castShadow = !all
    this.gl.render(this.scene, c)
  }
}
