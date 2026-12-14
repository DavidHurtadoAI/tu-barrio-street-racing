import 'leaflet/dist/leaflet.css'
import './style.css'
import L from 'leaflet'
import {
  generate,
  processData,
  laboratory,
  dist,
  mix,
  dir,
  wrap,
  type P,
  type Course,
  type Extract,
} from './geo.ts'
import { Race, starting } from './race.ts'
import { spawn, step, tick, Terrain, type Car } from './physics.ts'
import { download, madrid, type Zone } from './provider.ts'
import { searchPlaces } from './places.ts'
import { Renderer } from './render.ts'
import { Engine } from './sound.ts'
import { sportAssist, streetAssist } from './assists.ts'
import { RouteDraft } from './route.ts'
import { editMap } from './editor.ts'
import type { Design } from './circuits.ts'
import { saveAs, showLibrary, updateFile } from './library.ts'

const el = (id: string) => document.getElementById(id)!
const field = (id: string) => el(id) as HTMLInputElement
const num = (id: string) => Number(field(id).value)
const show = (id: string, text: string) => (el(id).textContent = text)
const frame = () => new Promise(requestAnimationFrame)
const time = (n: number) => {
  const ms = Math.round(n * 1000)
  return Math.floor(ms / 60000) + ':' + ((ms % 60000) / 1000).toFixed(3).padStart(6, '0')
}
const sound = new Engine(),
  pressed = new Set<string>()
let view: Renderer, track: Course, ground: Terrain, race: Race, s: Car, previous: Car
let zone = madrid,
  extract: Extract | undefined,
  mode = 'loading',
  lab = false,
  debug = false,
  finished = false
let target = 1250,
  seed = 2,
  laps = 1,
  assist = sportAssist,
  assistedBrake = false,
  countdown = 3,
  acc = 0,
  job = 0
let custom: Design | undefined
let draft: Design | undefined
let stopEditing: (() => void) | undefined
let loading: AbortController | undefined
let fromSelector = false
function switchTo(next: string) {
  if (mode === 'select') clearSearch()
  if (mode === 'edit') {
    stopEditing?.()
    stopEditing = undefined
    box.addTo(map)
    pin.addTo(map)
  }
  mode = document.body.dataset.mode = next
  pressed.clear()
  ;(document.activeElement as HTMLElement)?.blur()
  if (mode !== 'drive') sound.update()
  // Keep the camera's position and zoom when pausing mid-corner.
  if (view && next !== 'modal' && next !== 'drive') view.mode = ''
}
function reset() {
  view.clearMarks()
  race = new Race(track)
  const p = starting(track)
  s = spawn(p, p.angle)
  previous = { ...s }
  acc = 0
  countdown = lab ? 0 : 3
  assistedBrake = false
  finished = false
  debug = lab
}
const accessibleHelp =
  'Si estás empezando, Accesible te ayuda a frenar al acercarte a las curvas y a enderezar el coche. Cuando veas «¡Ahora!», gira y controla los pedales.'
function updateProfiles() {
  el('sport').setAttribute('aria-pressed', String(assist !== 1))
  el('accessible').setAttribute('aria-pressed', String(assist === 1))
}
function home() {
  lab = false
  reset()
  switchTo('home')
  updateProfiles()
  show('place', custom?.saved?.name ?? zone.title)
  show('chooseLabel', custom ? 'Editar circuito' : 'Cambiar ubicación')
  show('length', (track.length / 1000).toFixed(2).replace('.', ',') + ' km')
  show('turns', track.turns + ' curvas')
  show('laps', laps + (laps === 1 ? ' vuelta' : ' vueltas'))
  show(
    'street',
    [custom?.saved ? zone.title : '', track.name || 'Circuito urbano'].filter(Boolean).join(' · '),
  )
  diagram('outline')
}
function drive() {
  reset()
  switchTo('drive')
  sound.activate()
  show('courseName', lab ? 'Laboratorio · Asfalto / grava' : '')
}
function pause(done = false) {
  finished = done
  switchTo('modal')
  show('modalTitle', done ? '¡Meta!' : 'Pausa')
  show(
    'result',
    done
      ? 'Total ' + time(race.time) + ' · Mejor vuelta ' + time(race.best)
      : (lab ? '' : 'Próxima curva · 1 es la más cerrada y 6 la más abierta.\n') +
        'Frena con ↓ antes de girar. Para derrapar, mantén Espacio en la curva y suéltalo para recuperar el agarre.\nR para recolocar · T para telemetría · Rueda del ratón o + y − para el zoom.',
  )
  el('resume').hidden = done
  el('profileLabel').hidden = done
  el('pausedHelp').hidden = done
  el('cameraSettings').hidden = done
  show(
    'pausedHelp',
    lab
      ? 'Accesible ayuda a principiantes a controlar el derrape. En el laboratorio tú decides cuándo frenar en ambos modos.'
      : accessibleHelp,
  )
  field('pausedAssist').value = assist === 1 ? '1' : '.35'
}
function resume() {
  if (!finished) {
    switchTo('drive')
    sound.activate()
  }
}
function rejoin() {
  view.resetVehicleEffects()
  const p = race.reset
  s = spawn(p, p.angle)
  previous = { ...s }
}
function miniInput() {
  const pad = navigator.getGamepads?.()[0]
  const key = (a: string, b: string) => Number(pressed.has(a) || pressed.has(b))
  const axis = pad?.axes[0] || 0
  return {
    turn: key('ArrowRight', 'KeyD') - key('ArrowLeft', 'KeyA') || (Math.abs(axis) > 0.1 ? axis : 0),
    gas: key('ArrowUp', 'KeyW') || pad?.buttons[7]?.value || 0,
    brake: key('ArrowDown', 'KeyS') || pad?.buttons[6]?.value || 0,
    hand: pressed.has('Space') || !!pad?.buttons[0]?.pressed,
  }
}
function diagram(id: string) {
  const canvas = el(id) as HTMLCanvasElement
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (!w || !h) return
  if (canvas.width !== w * 2 || canvas.height !== h * 2) {
    canvas.width = w * 2
    canvas.height = h * 2
  }
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(2, 0, 0, 2, 0, 0)
  ctx.clearRect(0, 0, w, h)
  const big = id === 'overviewCanvas',
    mini = id === 'mini'
  const xs = track.path.map((p) => p.x),
    ys = track.path.map((p) => p.y)
  const l = Math.min(...xs),
    r = Math.max(...xs),
    t = Math.min(...ys),
    b = Math.max(...ys)
  const scale = Math.min((w - 30) / (r - l || 1), (h - 26) / (b - t || 1))
  const point = (p: P): [number, number] =>
    big
      ? [
          w / 2 + ((p.x - (l + r) / 2) * h) / (2 * view.camera.top),
          h / 2 + ((p.y - (b + t) / 2) * Math.cos(Math.PI / 10) * h) / (2 * view.camera.top),
        ]
      : [w / 2 + (p.x - (l + r) / 2) * scale, h / 2 + (p.y - (b + t) / 2) * scale]
  ctx.beginPath()
  track.path.forEach((p) => ctx.lineTo(...point(p)))
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#131b28'
  ctx.lineWidth = big ? 10 : 6
  ctx.stroke()
  ctx.strokeStyle = mini ? 'white' : '#ffd332'
  ctx.lineWidth = big ? 6 : 3
  ctx.stroke()
  function dot(p: P, color: string, r: number) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(...point(p), r, 0, 7)
    ctx.fill()
  }
  dot(track.path[0], '#101823', 5)
  dot(track.path[0], mini ? '#ff6651' : 'white', 3)
  if (mini) {
    dot(race.goal, '#ffcb28', 5)
    ctx.save()
    ctx.translate(...point(s))
    ctx.rotate(s.angle)
    ctx.beginPath()
    ctx.moveTo(10, 0)
    ctx.lineTo(-6, 6)
    ctx.lineTo(-3, 0)
    ctx.lineTo(-6, -6)
    ctx.closePath()
    ctx.fillStyle = '#ffcb28'
    ctx.strokeStyle = '#161d2a'
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.fill()
    ctx.restore()
  }
}
// Right-hand turns, mirrored for left-hand notes. The arrow tightens with the turn.
const arrows = [
  ['#ff7666', 'M10 42V19a13 13 0 0 1 26 0v13m-8-8 8 8 8-8'],
  ['#ffa450', 'M9 42V20Q9 1 25 11L41 22m-13 2 13-2-2-13'],
  ['#ffcf26', 'M9 42V24Q9 15 18 15H41M32 6l9 9-9 9'],
  ['#d3ea50', 'M11 42V32Q11 22 20 18L38 10M25 5l13 5-5 13'],
  ['#94ed82', 'M12 42V35Q12 27 19 21L35 7M22 6l13 1-1 13'],
  ['#65efcd', 'M15 42V36Q15 28 20 21L31 6M18 8l13-2 2 13'],
]
const marker = el('paceNote')
const arrow = marker.querySelector('path')!
function paceNote() {
  const note = lab ? undefined : race.upcoming(s, assist === 1, race.laps.length + 1 < laps)
  if (!note) {
    if (!marker.hidden) marker.hidden = true
    return
  }
  const { turn, grade, meters, now } = note
  if (marker.hidden || marker.dataset.bend !== String(turn * grade)) {
    marker.hidden = false
    marker.dataset.bend = String(turn * grade)
    const [color, path] = arrows[grade - 1]
    marker.style.setProperty('--note', color)
    arrow.setAttribute('d', path)
    arrow.setAttribute('transform', turn < 0 ? 'translate(48 0) scale(-1 1)' : '')
    show('grade', String(grade))
    show('turnSide', turn > 0 ? 'Derecha' : 'Izquierda')
  }
  const label = now ? '¡Ahora!' : meters + ' m'
  if (el('turnDistance').textContent !== label) {
    show('turnDistance', label)
    marker.style.setProperty('--approach', String(now ? 1 : Math.max(0, 1 - meters / 100)))
  }
}
function hud() {
  paceNote()
  const speed = Math.hypot(s.u, s.v) * 3.6
  const lap = lab ? 'PRUEBAS' : 'VUELTA ' + (1 + race.laps.length) + ' / ' + laps
  show('lap', lap + (assist === 1 ? ' · Accesible' : ' · Sport'))
  show('time', time(race.time - race.split))
  show('best', race.laps.length ? 'Mejor ' + time(race.best) : '')
  show('speed', Math.round(speed).toString())
  show('gear', s.gear === -1 ? 'R' : String(s.gear))
  el('rpm').style.width = Math.min(100, s.rpm / 71) + '%'
  show('go', countdown > 0 ? String(Math.ceil(countdown)) : !lab && race.time < 0.75 ? '¡YA!' : '')
  const d = dist(s, race.goal),
    delta = wrap(dir(s, race.goal) - s.angle)
  show(
    'hint',
    !lab && d > 30
      ? 'Punto de control ' +
          Math.round(d) +
          ' m ' +
          (Math.abs(delta) > 2.4 ? '↶' : delta < -0.3 ? '←' : delta > 0.3 ? '→' : '↑') +
          ' · R para volver'
      : assistedBrake
        ? 'Frenada asistida'
        : race.time < 1.5
          ? '↑ Acelera · ↓ Frena · ← → Gira · T Telemetría'
          : race.time < 9
            ? 'Frena con ↓ antes de girar.\nMantén Espacio para derrapar más y suéltalo para recuperar el agarre.'
            : '',
  )
  const f = (x: number) => x.toFixed(2)
  show(
    'stats',
    debug
      ? [
          'RPM ' + Math.round(s.rpm) + '  ' + s.surface,
          'Ax / Ay  ' + f(s.ax) + ' / ' + f(s.ay) + ' m/s²',
          'Deriva   ' + f(s.af * 57.3) + '° / ' + f(s.ar * 57.3) + '°',
          'Fy       ' + Math.round(s.fy) + ' / ' + Math.round(s.ry) + ' N',
          'Carga delantera ' + Math.round(s.load) + ' N',
          'Dirección ' + f(s.steer * 57.3) + '°',
          'Ayudas ' + (assist === 1 ? 'Accesible' : 'Sport'),
          'Control ' + race.next + ' / ' + race.gates.length,
        ].join('\n')
      : '',
  )
  diagram('mini')
}
let last = performance.now()
function animate(now: number) {
  requestAnimationFrame(animate)
  const dt = Math.max(0, Math.min(0.2, (now - last) / 1000))
  last = now
  if (mode === 'drive') {
    acc += dt
    const input = miniInput()
    while (acc + 1e-10 >= step) {
      acc -= step
      if (countdown > 0) {
        countdown = Math.max(0, countdown - step)
        continue
      }
      previous = { ...s }
      const controls = assist === 1 && !lab ? streetAssist(s, input, race) : input
      assistedBrake = controls.brake > input.brake + 0.08
      tick(s, controls, ground, assist)
      if (race.advance(previous, s, step) && race.laps.length >= laps && !lab) {
        pause(true)
        return
      }
    }
    const a = acc / step
    view.draw(
      { ...s, ...mix(previous, s, a), angle: previous.angle + (s.angle - previous.angle) * a },
      mode,
      race.goal,
      track.path,
      dt,
    )
    sound.update(s)
    hud()
  } else if ((mode === 'home' || mode === 'overview') && view.mode !== mode) {
    view.draw(s, mode, race.goal, track.path, dt)
    diagram(mode === 'home' ? 'outline' : 'overviewCanvas')
  }
}
let map: L.Map, box: L.Rectangle, pin: L.CircleMarker
let searchRequest: AbortController | undefined
let selectedName = ''
function clearSearch() {
  searchRequest?.abort()
  searchRequest = undefined
  el('search').removeAttribute('aria-busy')
  show('searchStatus', '')
  el('matches').replaceChildren()
}
field('placeQuery').oninput = clearSearch
el('search').onsubmit = async (e) => {
  e.preventDefault()
  clearSearch()
  show('message', '')
  const q = field('placeQuery').value.trim()
  if (!q) {
    show('searchStatus', 'Escribe una ciudad, un barrio o una calle.')
    return
  }
  const request = new AbortController()
  searchRequest = request
  el('search').setAttribute('aria-busy', 'true')
  show('searchStatus', 'Buscando…')
  try {
    const places = await searchPlaces(q, request.signal)
    if (request.signal.aborted) return
    show(
      'searchStatus',
      places.length
        ? 'Elige un resultado para centrar el mapa'
        : 'Sin resultados. Prueba a añadir la ciudad o el país.',
    )
    for (const place of places) {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = place.title
      const detail = document.createElement('small')
      detail.textContent = place.detail
      button.append(detail)
      button.onclick = () => {
        setPoint(place)
        map.fitBounds(box.getBounds(), { padding: [30, 30], animate: false })
        el('settings').scrollTop = 0
      }
      el('matches').append(button)
    }
    el('matches').querySelector('button')?.focus({ preventScroll: true })
  } catch {
    if (!request.signal.aborted)
      show('searchStatus', 'La búsqueda no responde. Vuelve a intentarlo o marca un punto en el mapa.')
  } finally {
    if (request === searchRequest) el('search').removeAttribute('aria-busy')
  }
}
function setPoint(p: { lat: number; lon: number; title?: string }) {
  clearSearch()
  show('message', '')
  selectedName = p.title ?? ''
  field('placeQuery').value = ''
  field('lat').value = p.lat.toFixed(6)
  field('lon').value = p.lon.toFixed(6)
  updateArea()
}
function location() {
  const lat = num('lat'),
    lon = num('lon')
  if (
    Math.abs(lat - madrid.lat) < 1e-6 &&
    Math.abs(lon - madrid.lon) < 1e-6 &&
    !field('expand').checked &&
    num('distance') <= 1800
  )
    return madrid
  const r = Math.round(Math.max(460, num('distance') * 0.35) * (field('expand').checked ? 1.5 : 1))
  return { lat, lon, r, title: selectedName || lat.toFixed(4) + ', ' + lon.toFixed(4) }
}
function updateArea() {
  const { lat, lon, r, title } = location()
  show('selection', title + ' · Ajusta el punto en el mapa.')
  if (Math.abs(lat) > 85 || Math.abs(lon) > 180) return
  const bounds = L.latLng(lat, lon).toBounds(r * 2)
  box.setBounds(bounds)
  pin.setLatLng([lat, lon])
}
function selector(area = zone, meters = target, key = seed, rounds = laps, help = assist) {
  switchTo('select')
  show('message', '')
  if (!map) {
    map = L.map('map', { worldCopyJump: true }).setView([area.lat, area.lon], 15)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    }).addTo(map)
    box = L.rectangle(
      [
        [0, 0],
        [1, 1],
      ],
      { color: '#ed5b28', weight: 3, interactive: false },
    ).addTo(map)
    pin = L.circleMarker([0, 0], {
      color: '#141c29',
      fillColor: '#ffca24',
      fillOpacity: 1,
      radius: 7,
      interactive: false,
    }).addTo(map)
    map.on('click', (e) => {
      if (mode === 'select') setPoint({ lat: e.latlng.lat, lon: e.latlng.wrap().lng })
    })
  }
  el('settings').scrollTop = 0
  map.invalidateSize()
  field('seed').value = String(key)
  field('count').value = String(rounds)
  field('distance').value = String(meters)
  field('assist').value = help === 1 ? '1' : '.35'
  field('expand').checked = !area.local && area.r > Math.max(460, meters * 0.35) + 1
  setPoint(area)
  map.fitBounds(box.getBounds(), { padding: [35, 35], animate: false })
}
function sameZone(a: Zone, b: Zone) {
  return a.lat === b.lat && a.lon === b.lon && a.r === b.r && !!a.local === !!b.local
}
function returnToLocation() {
  switchTo('select')
  map.invalidateSize()
  map.fitBounds(box.getBounds(), { padding: [35, 35] })
}
async function load(
  z: Zone,
  meters: number,
  key: number,
  isLab = false,
  rounds = laps,
  help = assist,
  layout?: 'edit' | 'use' | 'race',
  source?: Design,
) {
  const id = ++job
  loading?.abort()
  const controller = new AbortController()
  loading = controller
  fromSelector = mode === 'select'
  switchTo('loading')
  el('cancel').hidden = !track
  show('progress', isLab ? 'Abriendo laboratorio…' : 'Leyendo cartografía…')
  try {
    const saved = source ?? (draft && sameZone(draft.zone, z) ? draft : undefined)
    const data = isLab
      ? undefined
      : saved
        ? saved.data
        : extract && sameZone(zone, z)
          ? extract
          : await download(
              z,
              (t) => {
                if (id === job) show('progress', t)
              },
              controller.signal,
            )
    if (id !== job) return
    show('progress', layout ? 'Preparando las calles…' : 'Buscando el mejor trazado…')
    await frame()
    await frame()
    if (id !== job) return
    const test = isLab ? laboratory() : null
    const city = test?.city ?? saved?.city ?? processData(data!, z, z.r)
    if (layout === 'edit') {
      const route =
        saved && saved === custom
          ? RouteDraft.restore(city, saved.route.snapshot())
          : (saved?.route ?? new RouteDraft(city))
      if (!route.streets.length) throw Error('No hay calles conectadas en esta zona. Elige otra ubicación.')
      const design = { data: data!, city, zone: z, route, saved: saved?.saved }
      draft = design
      switchTo('edit')
      box.remove()
      pin.remove()
      el('saveRoute').onclick = () => saveAs(design, { meters, seed: key, rounds, help })
      stopEditing = editMap(
        map,
        z,
        route,
        () => {
          if (route.closed) void load(z, meters, key, false, rounds, help, 'use', design)
        },
        () => updateFile(design),
      )
      return
    }
    const candidate = test?.track ?? (layout ? saved?.route.result : generate(city, meters, key))
    if (!candidate) throw Error('Cierra el circuito en el editor antes de correr.')
    if (id !== job) return
    show('progress', 'Construyendo la maqueta…')
    await frame()
    await frame()
    if (id !== job) return
    const terrain = new Terrain(city, candidate, isLab)
    if (!isLab) await document.fonts.load('italic 800 72px "Barlow Condensed"').catch(() => undefined)
    if (id !== job) return
    view.load(city, candidate, terrain, isLab)
    track = candidate
    ground = terrain
    lab = isLab
    if (isLab) {
      drive()
      return
    }
    zone = z
    custom = layout ? saved : undefined
    if (custom) draft = custom
    extract = data
    target = meters
    seed = key
    laps = rounds
    assist = help
    if (layout === 'race') drive()
    else home()
  } catch (err) {
    if (id !== job) return
    selector(z, meters, key, rounds, help)
    show('message', err instanceof Error ? err.message : 'No se pudo cargar la zona.')
    el('message').scrollIntoView({ block: 'nearest' })
    console.error(err)
  }
}
function back() {
  if (!track) return
  if (lab) void load(zone, target, seed, false, laps, assist, custom ? 'use' : undefined, custom)
  else home()
}
show('profileHelp', accessibleHelp)
show('settingsHelp', accessibleHelp)
el('sport').onclick = () => {
  assist = sportAssist
  updateProfiles()
}
el('accessible').onclick = () => {
  assist = 1
  updateProfiles()
}
el('options').onsubmit = (e) => {
  e.preventDefault()
  void load(
    location(),
    num('distance'),
    num('seed'),
    false,
    num('count'),
    num('assist'),
    e.submitter?.id === 'design' ? 'edit' : undefined,
  )
}
el('sample').onclick = () => {
  field('expand').checked = false
  field('distance').value = '1250'
  setPoint(madrid)
  map.fitBounds(box.getBounds(), { padding: [30, 30] })
}
for (const id of ['lat', 'lon', 'distance', 'expand'])
  el(id).onchange = () => {
    if (id === 'lat' || id === 'lon') selectedName = ''
    show('message', '')
    updateArea()
    map.fitBounds(box.getBounds(), { padding: [30, 30] })
  }
el('cancel').onclick = () => {
  job++
  loading?.abort()
  if (fromSelector) returnToLocation()
  else back()
}
el('lab').onclick = () => {
  sound.activate()
  void load(zone, target, seed, true)
}
el('preview').onclick = () => switchTo('overview')
el('choose').onclick = () => {
  selector()
  if (custom) void load(zone, target, seed, false, laps, assist, 'edit', custom)
}
el('library').onclick = () =>
  showLibrary(
    (design, race) => {
      const { zone, meters, seed, rounds, help } = design.saved!
      if (!race) selector(zone, meters, seed, rounds, help)
      else sound.activate()
      void load(zone, meters, seed, false, rounds, help, race ? 'race' : 'edit', design)
    },
    (id) => {
      if (draft?.saved?.id === id) draft.saved = undefined
      if (custom?.saved?.id === id) custom.saved = undefined
      home()
    },
  )
el('shuffle').onclick = () => void load(zone, target, (seed % 9999999) + 1)
el('start').onclick = el('restart').onclick = drive
el('pause').onclick = () => pause()
function setupCameraFollow() {
  const slider = field('cameraResponse')
  const key = 'tbsr.cameraResponse'
  slider.value = String(view.follow.response)
  try {
    const saved = localStorage.getItem(key)
    if (saved && Number.isFinite(Number(saved))) slider.value = saved
  } catch {
    // The control still works for this session if storage is blocked.
  }
  function apply() {
    view.follow.response = slider.valueAsNumber
    const label = slider.value + ' %'
    show('cameraValue', label)
    slider.setAttribute('aria-valuetext', label)
  }
  apply()
  slider.oninput = apply
  slider.onchange = () => {
    try {
      localStorage.setItem(key, slider.value)
    } catch {
      // Private browsing may disallow writes.
    }
  }
}
const zoomIn = el('zoomIn') as HTMLButtonElement
const zoomOut = el('zoomOut') as HTMLButtonElement
function adjustZoom(direction: 1 | -1) {
  view.zoom.adjust(direction)
  syncZoom()
}
function syncZoom() {
  zoomIn.disabled = !view.zoom.canZoomIn
  zoomOut.disabled = !view.zoom.canZoomOut
}
zoomIn.onclick = () => adjustZoom(1)
zoomOut.onclick = () => adjustZoom(-1)
window.addEventListener(
  'wheel',
  (event) => {
    if (mode !== 'drive' || event.ctrlKey || event.metaKey || !event.deltaY) return
    event.preventDefault()
    view.zoom.wheel(event.deltaY, event.deltaMode, event.timeStamp)
    syncZoom()
  },
  { passive: false },
)
el('pausedAssist').onchange = () => {
  assist = num('pausedAssist')
}
el('exit').onclick = back
el('resume').onclick = resume
for (const button of document.querySelectorAll<HTMLButtonElement>('.back')) button.onclick = back
el('editBack').onclick = returnToLocation
el('sound').onclick = () => {
  sound.enabled = !sound.enabled
  el('sound')
    .querySelector('use')!
    .setAttribute('href', sound.enabled ? '#audio' : '#mute')
  el('sound').setAttribute('aria-label', sound.enabled ? 'Silenciar sonido' : 'Activar sonido')
  if (sound.enabled) sound.activate()
}
window.onkeydown = (e) => {
  if (document.querySelector('dialog[open]')) return
  if (mode === 'edit') {
    if (e.code === 'Escape') returnToLocation()
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
      e.preventDefault()
      el('undoStep').click()
    }
    return
  }
  if (e.code === 'Escape' && !e.repeat) {
    if (mode === 'select' && (searchRequest || field('placeQuery').value)) {
      clearSearch()
      field('placeQuery').value = ''
    } else if (mode === 'loading' && track) el('cancel').click()
    else if (mode === 'drive') pause()
    else if (mode === 'modal' && !finished) resume()
    else if (mode !== 'loading') back()
    return
  }
  if (mode !== 'drive') return
  if (e.code === 'Tab' || e.code === 'Enter') return
  e.preventDefault()
  pressed.add(e.code)
  if (e.repeat) return
  if (e.code === 'KeyR' && countdown <= 0) rejoin()
  if (e.code === 'KeyT') debug = !debug
  if (e.key === '+' || e.key === '=') adjustZoom(1)
  if (e.key === '-') adjustZoom(-1)
}
window.onkeyup = (e) => pressed.delete(e.code)
window.onblur = () => {
  if (mode === 'drive') pause()
}
window.addEventListener('resize', () => {
  if (view) view.mode = ''
})
try {
  view = new Renderer()
  setupCameraFollow()
  requestAnimationFrame(animate)
  void load(madrid, target, seed)
} catch (e) {
  show('progress', 'No se pudo iniciar WebGL 2. Comprueba la aceleración gráfica del navegador.')
  el('cancel').hidden = true
  console.error(e)
}
