import {
  describe,
  listCircuits,
  openCircuit,
  removeCircuit,
  saveCircuit,
  type Circuit,
  type Design,
  type Settings,
} from './circuits.ts'
import type { P } from './geo.ts'

const el = (id: string) => document.getElementById(id)!
const dialog = (id: string) => el(id) as HTMLDialogElement
const save = dialog('saveDialog')
const library = dialog('libraryDialog')
const nameField = el('routeName') as HTMLInputElement
const list = el('circuitList')
const message = (error: unknown) => {
  if (error instanceof DOMException) {
    if (error.name === 'ConstraintError') return 'Ya hay un circuito con ese nombre. Elige otro.'
    if (error.name === 'QuotaExceededError')
      return 'No queda espacio para guardar el circuito en este navegador.'
  } else if (error instanceof Error && !(error instanceof TypeError)) return error.message
  return 'No se ha podido acceder a los circuitos. Comprueba el almacenamiento del navegador.'
}

export function updateFile(design: Design) {
  const { saved, route } = design
  const changed = saved && (!route.start || JSON.stringify(route.snapshot()) !== JSON.stringify(saved.route))
  const label = saved ? saved.name + (changed ? ' · Cambios sin guardar' : ' · Guardado') : 'Sin guardar'
  el('fileName').textContent = el('fileName').title = label
  ;(el('saveRoute') as HTMLButtonElement).disabled = !route.start
}

export function saveAs(design: Design, settings: Settings) {
  const { saved, route } = design
  if (!route.start) return
  el('saveTitle').textContent = route.closed ? 'Guardar circuito' : 'Guardar borrador'
  el('saveConfirm').textContent = saved ? 'Guardar cambios' : 'Guardar'
  el('saveCopy').hidden = !saved
  el('saveInfo').textContent = saved
    ? 'Se actualizará «' + saved.name + '». Para conservar el original, cambia el nombre y guarda una copia.'
    : 'Se guardarán el recorrido y las calles de la zona en este navegador.'
  el('saveError').textContent = ''
  nameField.value = saved?.name ?? ''
  el('cancelSave').onclick = () => save.close()
  el('saveForm').onsubmit = async (e) => {
    e.preventDefault()
    const buttons = save.querySelectorAll('button')
    buttons.forEach((b) => (b.disabled = true))
    save.oncancel = (e) => e.preventDefault()
    try {
      const record = describe(design, settings, nameField.value, e.submitter?.id === 'saveCopy')
      await saveCircuit(record, design.data)
      design.saved = record
      updateFile(design)
      save.close()
    } catch (error) {
      el('saveError').textContent = message(error)
      nameField.select()
    } finally {
      buttons.forEach((b) => (b.disabled = false))
      save.oncancel = null
    }
  }
  save.showModal()
  nameField.select()
}

function thumbnail(points: P[]) {
  const canvas = document.createElement('canvas')
  canvas.width = 184
  canvas.height = 144
  const ctx = canvas.getContext('2d')!
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y)
  const left = Math.min(...xs),
    top = Math.min(...ys)
  const w = Math.max(...xs) - left,
    h = Math.max(...ys) - top
  const scale = Math.min(150 / (w || 1), 110 / (h || 1))
  const x = (p: P) => 92 + (p.x - left - w / 2) * scale
  const y = (p: P) => 72 + (p.y - top - h / 2) * scale
  ctx.strokeStyle = '#ffcf26'
  ctx.lineWidth = 5
  ctx.lineJoin = 'round'
  for (const p of points) ctx.lineTo(x(p), y(p))
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(x(points[0]), y(points[0]), 8, 0, Math.PI * 2)
  ctx.fillStyle = 'white'
  ctx.fill()
  return canvas
}

function action(label: string, handler: () => void) {
  const button = document.createElement('button')
  button.textContent = label
  button.onclick = handler
  return button
}
export async function showLibrary(
  open: (design: Design, race: boolean) => void,
  removed: (id: string) => void,
) {
  const error = el('libraryError')
  error.textContent = ''
  list.textContent = 'Cargando…'
  if (!library.open) library.showModal()
  el('closeLibrary').onclick = () => library.close()
  async function select(id: string, race: boolean) {
    try {
      list.inert = true
      const design = await openCircuit(id)
      if (!library.open) return
      library.close()
      open(design, race)
    } catch (err) {
      error.textContent = message(err)
    } finally {
      list.inert = false
    }
  }
  function card(c: Circuit) {
    const row = document.createElement('section')
    const info = document.createElement('div')
    const title = document.createElement('strong')
    title.textContent = c.name
    const details = document.createElement('small')
    details.textContent = [
      c.zone.title,
      Math.round(c.length) + ' m',
      c.closed ? c.rounds + (c.rounds === 1 ? ' vuelta' : ' vueltas') : 'Borrador',
    ].join(' · ')
    const actions = document.createElement('div')
    actions.className = 'circuitActions'
    function normal() {
      actions.replaceChildren()
      if (c.closed) actions.append(action('Correr', () => select(c.id, true)))
      actions.append(
        action(c.closed ? 'Editar' : 'Seguir editando', () => select(c.id, false)),
        action('Eliminar', confirm),
      )
    }
    function confirm() {
      actions.replaceChildren(
        action('Cancelar', normal),
        action('Confirmar eliminación', async () => {
          try {
            await removeCircuit(c.id)
            removed(c.id)
            row.remove()
            empty()
          } catch (err) {
            error.textContent = message(err)
          }
        }),
      )
    }
    normal()
    info.append(title, details, actions)
    row.append(thumbnail(c.preview), info)
    return row
  }
  function empty() {
    if (!list.childElementCount)
      list.textContent = 'Todavía no tienes circuitos. Marca la salida en el editor y pulsa Guardar.'
  }
  try {
    list.replaceChildren(...(await listCircuits()).map(card))
    empty()
  } catch (err) {
    list.replaceChildren()
    error.textContent = message(err)
  }
}
