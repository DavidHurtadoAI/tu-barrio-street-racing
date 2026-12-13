import L from 'leaflet'
import { closest, dir, dist, wrap, type Line, type P } from './geo.ts'
import type { Zone } from './provider.ts'
import type { RouteDraft } from './route.ts'

const button = (id: string) => document.getElementById(id) as HTMLButtonElement
const write = (id: string, value: string) => (document.getElementById(id)!.textContent = value)
const meters = (n: number) =>
  n < 1000 ? Math.round(n) + ' m' : (n / 1000).toFixed(2).replace('.', ',') + ' km'
const distance = (legs: Line[]) => legs.reduce((sum, l) => sum + dist(l.a, l.b), 0)
const heading = (l: Line) => dir(l.a, l.b)
const gold = '#ffcf26',
  ice = '#69edff',
  green = '#64f4ac'

export function editMap(map: L.Map, zone: Zone, draft: RouteDraft, accept: () => void, onChange: () => void) {
  const scale = 111195 * Math.cos((zone.lat * Math.PI) / 180)
  const latlng = (p: P) => L.latLng(zone.lat - p.y / 111195, zone.lon + p.x / scale)
  const local = (p: L.LatLng) => ({ x: (p.lng - zone.lon) * scale, y: (zone.lat - p.lat) * 111195 })
  const network = L.layerGroup().addTo(map)
  const ink = L.layerGroup().addTo(map)
  const symbols = L.layerGroup().addTo(map)
  const roads = draft.streets.map((l) => [latlng(l.a), latlng(l.b)])
  L.polyline(roads, { color: '#111825', weight: 7, opacity: 0.8, interactive: false }).addTo(network)
  L.polyline(roads, { color: '#c0d3de', weight: 3, opacity: 0.92, interactive: false }).addTo(network)
  const preview = L.polyline([], { color: green, weight: 5, dashArray: '7 7', interactive: false }).addTo(map)
  const hover = L.circleMarker([0, 0], {
    color: '#101827',
    weight: 3,
    fillColor: gold,
    fillOpacity: 1,
    radius: 7,
    interactive: false,
  })
  const finish = button('finishRoute')
  const street = document.createElement('span')
  const tooltip = L.tooltip({ direction: 'top', offset: [0, -10], className: 'streetHover' }).setContent(
    street,
  )
  function hideHover() {
    hover.remove()
    tooltip.remove()
  }
  const pointList = (legs: Line[]) => [latlng(legs[0].a), ...legs.map((l) => latlng(l.b))]
  const tolerance = () =>
    Math.min(
      34,
      Math.max(
        8,
        18 * (local(map.containerPointToLatLng([1, 0])).x - local(map.containerPointToLatLng([0, 0])).x),
      ),
    )
  function fit() {
    const points = draft.points
    const bounds =
      points.length > 1
        ? L.latLngBounds(points.map(latlng))
        : L.latLng(zone.lat, zone.lon).toBounds(zone.r * 2)
    map.fitBounds(bounds, { padding: [28, 28], maxZoom: 18, animate: false })
  }
  function pick(index: number) {
    draft.choose(index)
    draw()
  }
  function click(e: L.LeafletMouseEvent) {
    if (draft.closed) return
    const p = local(e.latlng)
    if (!draft.start) {
      if (draft.begin(p, tolerance())) draw()
      else write('editError', 'Prueba en una recta marcada que tenga camino de vuelta.')
      return
    }
    let best = -1,
      near = tolerance()
    draft.options.forEach(({ legs }, i) => {
      for (const l of legs) {
        const d = dist(p, closest(p, l.a, l.b))
        if (d < near) {
          best = i
          near = d
        }
      }
    })
    if (best >= 0) pick(best)
    else write('editError', 'Elige una flecha azul en el cruce actual o deshaz el último paso.')
  }
  function move(e: L.LeafletMouseEvent) {
    if (draft.start) return
    const hit = draft.nearest(local(e.latlng))
    if (hit && hit.distance <= tolerance()) {
      street.textContent = hit.edge.name || 'Calle sin nombre'
      hover.setLatLng(latlng(hit.point)).addTo(map)
      tooltip.setLatLng(latlng(hit.point)).addTo(map)
    } else hideHover()
  }
  function choiceTitle(i: number) {
    const { legs, home } = draft.options[i]
    if (!home.length && draft.edges.length) return 'Volver a la salida'
    const previous = draft.edges.at(-1)
    if (!previous)
      return (
        'Hacia el ' +
        ['este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste', 'norte', 'noreste'][
          (Math.round((heading(legs[0]) * 4) / Math.PI) + 8) % 8
        ]
      )
    const delta = wrap(heading(legs[0]) - heading(previous))
    return Math.abs(delta) < 0.48 ? 'Recto' : delta > 0 ? 'Derecha' : 'Izquierda'
  }
  function markers() {
    symbols.clearLayers()
    if (!draft.start) return
    function marker(position: L.LatLng, html: string, label: string, select?: () => void) {
      const m = L.marker(position, {
        icon: L.divIcon({ className: 'routeIcon', html, iconSize: [36, 36] }),
        title: label,
        interactive: !!select,
        keyboard: !!select,
        bubblingMouseEvents: false,
      })
      if (select) m.on('click', select)
      m.addTo(symbols)
      m.getElement()?.setAttribute('aria-label', label)
    }
    const end = draft.edges.length ? draft.options.findIndex((o) => !o.home.length) : -1
    marker(
      latlng(draft.start),
      '<span class="gridFlag"></span>',
      end >= 0 ? 'Cerrar en la salida' : 'Salida',
      end >= 0 ? () => pick(end) : undefined,
    )
    const at = draft.points.at(-1)!
    if (draft.closed) {
      for (const l of draft.edges) {
        const a = map.latLngToLayerPoint(latlng(l.a)),
          b = map.latLngToLayerPoint(latlng(l.b))
        if (a.distanceTo(b) < 85) continue
        marker(
          map.layerPointToLatLng(a.add(b).divideBy(2)),
          '<span class="raceChevron" style="transform:rotate(' + heading(l) + 'rad)">➜</span>',
          'Sentido de la vuelta',
        )
      }
    }
    if (!draft.closed && draft.edges.length)
      L.circleMarker(latlng(at), {
        radius: 7,
        color: '#131a25',
        weight: 3,
        fillColor: gold,
        fillOpacity: 1,
        interactive: false,
      }).addTo(symbols)
    const center = map.latLngToLayerPoint(latlng(at))
    const placed: L.Point[] = []
    draft.options.forEach(({ legs, home }, i) => {
      const angle = heading(legs[0])
      const vector = L.point(Math.cos(angle), Math.sin(angle))
      let pos = center.add(vector.multiplyBy(48))
      while (placed.some((q) => q.distanceTo(pos) < 39)) pos = pos.add(vector.multiplyBy(40))
      placed.push(pos)
      marker(
        map.layerPointToLatLng(pos),
        '<span class="fork ' +
          (!home.length ? 'returning' : '') +
          '" style="transform:rotate(' +
          angle +
          'rad)">➜</span>',
        choiceTitle(i) + ' · ' + (legs[0].name || 'Sin nombre'),
        () => pick(i),
      )
    })
  }
  function draw() {
    onChange()
    hideHover()
    ink.clearLayers()
    preview.setLatLngs([])
    write('editError', '')
    const path = draft.points,
      edges = draft.edges,
      result = draft.result
    const at = path.at(-1)
    const turns =
      result?.turns ??
      edges.filter((l, i) => i && Math.abs(wrap(heading(l) - heading(edges[i - 1]))) > 0.48).length
    write('editLength', meters(result?.length ?? distance(edges)))
    write('editTurns', turns + (turns === 1 ? ' curva' : ' curvas'))
    write(
      'editStart',
      draft.start
        ? edges[0]?.name || draft.options[0]?.legs[0].name || 'Calle sin nombre'
        : 'Salida por elegir',
    )
    write(
      'editTitle',
      result
        ? 'Circuito cerrado'
        : !at
          ? 'Marca la salida'
          : !edges.length
            ? 'Elige el sentido'
            : 'Elige dirección',
    )
    write(
      'editHelp',
      result
        ? 'La meta coincide con la salida. Puedes deshacer el cierre para cambiar el recorrido.'
        : !at
          ? 'Haz clic en una calle resaltada. La bandera marcará la salida y la meta.'
          : !edges.length
            ? 'Elige una flecha para llegar al primer cruce.'
            : 'Sigue una flecha hasta el siguiente cruce. Solo verás calles con camino de vuelta.',
    )
    const choices = document.getElementById('directions')!
    choices.replaceChildren()
    if (path.length > 1) {
      const route = (result?.path ?? path).map(latlng)
      L.polyline(route, { weight: 10, color: '#101924', interactive: false }).addTo(ink)
      L.polyline(route, { weight: 6, color: gold, interactive: false }).addTo(ink)
    }
    draft.options.forEach(({ legs, home }, i) => {
      L.polyline(pointList(legs), { color: home.length ? ice : green, weight: 6, interactive: false }).addTo(
        ink,
      )
      const option = document.createElement('button')
      const arrow = document.createElement('span')
      arrow.textContent = '➜'
      arrow.style.transform = 'rotate(' + heading(legs[0]) + 'rad)'
      const label = document.createElement('strong')
      label.textContent = choiceTitle(i)
      const street = document.createElement('small')
      street.textContent = legs[0].name || 'Calle sin nombre'
      label.append(street)
      const length = document.createElement('b')
      length.textContent = meters(distance(legs))
      option.append(arrow, label, length)
      option.onclick = () => pick(i)
      option.onmouseenter = option.onfocus = () => preview.setLatLngs(pointList(legs)).bringToFront()
      option.onmouseleave = option.onblur = () => preview.setLatLngs([])
      choices.append(option)
    })
    button('undoStep').disabled = button('clearRoute').disabled = !at
    finish.disabled = !result && !draft.closing.length
    finish.textContent = result ? 'Usar circuito →' : 'Cerrar circuito'
    write(
      'editNote',
      result
        ? 'Listo para correr'
        : draft.closing.length
          ? 'El cierre añade ' + meters(distance(draft.closing)) + ' por calles conectadas.'
          : 'El recorrido debe volver a la salida.',
    )
    if (result) fit()
    else if (at) {
      if (!edges.length && map.getZoom() < 17) map.setView(latlng(at), 17, { animate: false })
      else map.panInside(latlng(at), { padding: [80, 80], animate: false })
    }
    markers()
  }
  button('fitRoute').onclick = fit
  button('undoStep').onclick = () => {
    draft.undo()
    draw()
  }
  button('clearRoute').onclick = () => {
    draft.clear()
    fit()
    draw()
  }
  finish.onmouseenter = finish.onfocus = () => {
    if (draft.closing.length) preview.setLatLngs(pointList(draft.closing)).bringToFront()
  }
  finish.onmouseleave = finish.onblur = () => preview.setLatLngs([])
  finish.onclick = () => {
    if (draft.closed) accept()
    else {
      draft.close()
      draw()
    }
  }
  map.on('click', click).on('mousemove', move).on('mouseout', hideHover).on('zoomend', markers)
  map.invalidateSize()
  fit()
  draw()
  return () => {
    map.off('click', click).off('mousemove', move).off('mouseout', hideHover).off('zoomend', markers)
    hideHover()
    for (const layer of [network, ink, symbols, preview]) layer.remove()
    document.getElementById('directions')!.replaceChildren()
    for (const id of ['fitRoute', 'undoStep', 'clearRoute', 'finishRoute', 'saveRoute'])
      button(id).onclick = null
    finish.onmouseenter = finish.onmouseleave = finish.onfocus = finish.onblur = null
  }
}
