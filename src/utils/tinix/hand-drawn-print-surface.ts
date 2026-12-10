import { nextTick, shallowRef } from 'vue'
import { useCanvasStore, useHistoryStore, useWidgetStore } from '@/store'
import type { TdWidgetData } from '@/store/design/widget'
import { flushHistory } from '@/common/hooks/history'
import { historyPatches } from '@/utils/widgets/diffLayouts'
import { isHandDrawnInk, productionPrintLayers } from './collage-print'
import { screenMatrix } from './photo-double-click'

export type PrintRole = 'base' | 'raised'
type Layer = TdWidgetData & {
  materialInkSource?: { id: string }
  printGroup?: string
  printRole?: PrintRole
  printPreviewOnly?: true
  printName?: string
}
export type PrintSurface = { id: string; group?: string; role: PrintRole; label: string }
const pageSurface: PrintSurface = { id: 'page', role: 'base', label: '' }
const sameGroup = (a: PrintSurface, b: PrintSurface) => a.group === b.group && a.role === b.role

export function handDrawnRoot(layers: Layer[], id?: string) {
  const selected = layers.find(w => w.uuid === id)
  const root = selected?.parent === '-1' ? selected : layers.find(w => w.uuid === selected?.parent)
  return root?.parent === '-1' && isHandDrawnInk(root) ? root : undefined
}

export function printSurfaces(source: Layer[], ink: Layer) {
  const layers = productionPrintLayers(source)
  const byId = new Map(layers.map(w => [w.uuid, w]))
  const surfaces: PrintSurface[] = []
  for (const layer of layers) {
    if (layer.type !== 'w-image') continue
    let root = layer
    let hidden = Boolean(root.hidden)
    const seen = new Set([root.uuid])
    while (root.parent && byId.has(root.parent) && !seen.has(root.parent)) {
      root = byId.get(root.parent)!
      hidden ||= Boolean(root.hidden)
      seen.add(root.uuid)
    }
    if (hidden || root === ink || isHandDrawnInk(root) || root.uuid === 'background') continue
    const group = root.printGroup || root.uuid
    const carrier = layers.find(w => w.parent === '-1' && (w.printGroup || w.uuid) === group && !w.hidden && !isHandDrawnInk(w) && w.printRole)
    surfaces.push({
      id: layer.uuid, group, role: carrier?.printRole || root.printRole || 'raised',
      label: layer.layerName || layer.name || root.printName || group,
    })
  }
  return [...surfaces, pageSurface]
}

export function currentPrintSurface(ink: Layer, surfaces: PrintSurface[]) {
  const group = ink.printGroup
  const role = ink.printRole || 'raised'
  if (role === 'base' && (!group || group === 'background')) return pageSurface
  return surfaces.find(surface => surface.group === group && surface.role === role) ||
    { id: '', group, role, label: ink.printName || group || ink.name }
}

export function setInkPrintSurface(id: string, surfaceId: string) {
  const store = useWidgetStore()
  const ink = handDrawnRoot(store.dWidgets, id)
  if (!ink) return
  const surfaces = printSurfaces(store.dWidgets, ink)
  const target = surfaces.find(surface => surface.id === surfaceId)
  if (!target || sameGroup(target, currentPrintSurface(ink, surfaces))) return
  flushHistory()
  const changes = { patches: [] as any[], inversePatches: [] as any[] }
  const page = useCanvasStore().dCurrentPage
  store.dWidgets.forEach((layer: Layer, index) => {
    if (layer !== ink && layer.parent !== ink.uuid) return
    const before = { ...('printGroup' in layer ? { printGroup: layer.printGroup } : {}),
      ...('printRole' in layer ? { printRole: layer.printRole } : {}) }
    if (target.group) layer.printGroup = target.group
    else delete layer.printGroup
    layer.printRole = target.role
    const after = { ...(target.group ? { printGroup: target.group } : {}), printRole: target.role }
    const change = historyPatches(before, after)
    const onPage = (patch: typeof change.patches[number]) => ({ ...patch, path: [page, 'layers', index, ...patch.path] })
    changes.patches.push(...change.patches.map(onPage))
    changes.inversePatches.push(...change.inversePatches.map(onPage))
  })
  store.updateDWidgets()
  useHistoryStore().changeHistory(changes)
}

type Sample = { x: number; y: number; scale: number; width: number; height: number }
function buffer(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d', { willReadFrequently: true })!
}

const masks = new WeakMap<HTMLElement, { url: string; image: HTMLImageElement }>()
async function maskImage(box: HTMLElement) {
  const mask = getComputedStyle(box).maskImage
  const url = /^url\("(.*)"\)$/.exec(mask)?.[1]
  if (!url) return undefined
  let cached = masks.get(box)
  if (!cached || cached.url !== url) {
    const image = new Image()
    image.src = url
    cached = { url, image }
    masks.set(box, cached)
  }
  await cached.image.decode()
  return cached.image
}

function useMatrix(ctx: CanvasRenderingContext2D, el: HTMLElement, canvas: HTMLElement, sample: Sample) {
  const m = screenMatrix(el, canvas)
  const { x, y, scale } = sample
  ctx.setTransform(m.a * scale, m.b * scale, m.c * scale, m.d * scale, (m.e - x) * scale, (m.f - y) * scale)
}

async function paintImage(ctx: CanvasRenderingContext2D, el: HTMLElement, canvas: HTMLElement, sample: Sample) {
  const box = el.querySelector<HTMLElement>('.img__box')
  const image = box?.querySelector<HTMLImageElement>('img.target')
  if (!box || !image) return
  await image.decode()
  const mask = await maskImage(box)
  const { offsetWidth: width, offsetHeight: height } = box
  const radius = parseFloat(getComputedStyle(box).borderTopLeftRadius) || 0
  const style = getComputedStyle(image)
  const { offsetWidth: w, offsetHeight: h, naturalWidth: nw, naturalHeight: nh } = image
  const fit = style.objectFit === 'cover' ? Math.max(w / nw, h / nh) : Math.min(w / nw, h / nh)
  const [posX, posY] = style.objectPosition.split(' ').map(value => parseFloat(value) / 100)
  const fitted = style.objectFit === 'cover' || style.objectFit === 'contain'
  const dw = fitted ? nw * fit : w
  const dh = fitted ? nh * fit : h
  ctx.save()
  try {
    useMatrix(ctx, box, canvas, sample)
    ctx.beginPath()
    ctx.roundRect(0, 0, width, height, radius)
    ctx.clip()
    useMatrix(ctx, image, canvas, sample)
    ctx.drawImage(image, (w - dw) * posX, (h - dh) * posY, dw, dh)
    if (mask) {
      useMatrix(ctx, box, canvas, sample)
      ctx.globalCompositeOperation = 'destination-in'
      ctx.drawImage(mask, 0, 0, width, height)
    }
  } finally {
    ctx.restore()
  }
}

function overlaps(a: DOMRect, b: DOMRect) {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
}

// Composite alpha in canvas paint order. A transparent rim, photo mask or paper
// opening passes the remaining portion of that ink pixel to the surface below it.
async function rankedSurfaces(canvas: HTMLElement, ink: Layer, surfaces: PrintSurface[], layers: Layer[]) {
  const elements = [...canvas.querySelectorAll<HTMLElement>('.layer[data-uuid]')]
  const root = elements.find(el => el.dataset.uuid === ink.uuid)
  if (!root || !root.getClientRects().length) return []
  const artwork = elements.filter(el => (el === root || root.contains(el)) && el.dataset.type === 'w-image')
  const bounds = root.getBoundingClientRect()
  const page = canvas.getBoundingClientRect()
  const x = Math.max(bounds.left, page.left)
  const y = Math.max(bounds.top, page.top)
  const width = Math.min(bounds.right, page.right) - x
  const height = Math.min(bounds.bottom, page.bottom) - y
  if (width <= 0 || height <= 0) return []
  const matrix = screenMatrix(canvas, canvas)
  const scale = Math.min(1 / Math.hypot(matrix.a, matrix.b), 320 / Math.max(width, height))
  const sample = { x, y, scale, width: Math.ceil(width * scale), height: Math.ceil(height * scale) }
  const raster = buffer(sample.width, sample.height)
  const drawn = buffer(sample.width, sample.height)
  const byId = new Map(surfaces.map(surface => [surface.id, surface]))
  const byLayerId = new Map(layers.map(layer => [layer.uuid, layer]))
  const read = (ctx: CanvasRenderingContext2D) => ctx.getImageData(0, 0, sample.width, sample.height).data
  const alpha = async (el: HTMLElement) => {
    raster.clearRect(0, 0, sample.width, sample.height)
    await paintImage(raster, el, canvas, sample)
    return read(raster)
  }
  const opacity = (el: HTMLElement) => {
    let value = 1
    for (let node: HTMLElement | null = el; node && node !== canvas; node = node.parentElement) {
      // The group widget temporarily hides its DOM during mouseup to settle resizing.
      const layer = byLayerId.get(node.dataset.uuid || '')
      value *= layer?.opacity ?? 1
    }
    return value
  }
  for (const el of artwork) {
    if (!el.getClientRects().length) continue
    await alpha(el)
    drawn.globalAlpha = opacity(el)
    drawn.drawImage(raster.canvas, 0, 0)
  }
  const pixels = read(drawn)
  const remaining = Float32Array.from({ length: pixels.length / 4 }, (_, i) => pixels[i * 4 + 3] / 255)
  const scores = new Map<PrintSurface, number>()
  const inkIndex = elements.indexOf(root)
  for (let i = elements.length - 1; i >= 0; i--) {
    const el = elements[i]
    const surface = byId.get(el.dataset.uuid || '')
    if (!surface || !overlaps(bounds, el.getBoundingClientRect())) continue
    const mask = await alpha(el)
    const strength = opacity(el) / 255
    let score = 0
    for (let j = 0; j < remaining.length; j++) {
      const portion = remaining[j] * mask[j * 4 + 3] * strength
      score += portion
      remaining[j] -= portion
    }
    if (i < inkIndex && score > 0) scores.set(surface, score)
  }
  const bare = remaining.reduce((total, px) => total + px, 0)
  if (bare > 0) scores.set(pageSurface, bare)
  const grouped = new Map<string, { surface: PrintSurface; score: number }>()
  for (const [surface, score] of [...scores].sort((a, b) => b[1] - a[1])) {
    const key = surface.role + ':' + surface.group
    const group = grouped.get(key)
    if (group) group.score += score
    else grouped.set(key, { surface, score })
  }
  const ranked = [...grouped.values()].sort((a, b) => b.score - a.score)
  const total = ranked.reduce((sum, row) => sum + row.score, 0)
  return ranked.filter((row, i) => i === 0 || row.score >= total * 0.08).map(row => row.surface)
}

export const inkPrintSuggestion = shallowRef<{ id: string; surfaces: PrintSurface[] }>()
let dropSequence = 0
export function dismissInkPrintSuggestion() {
  dropSequence++
  inkPrintSuggestion.value = undefined
}

export async function suggestInkPrintSurface(id: string) {
  dismissInkPrintSuggestion()
  const sequence = dropSequence
  const store = useWidgetStore()
  const canvasStore = useCanvasStore()
  const ink = handDrawnRoot(store.dWidgets, id)
  if (!ink) return
  const page = canvasStore.dPage
  const position = [ink.left, ink.top]
  await nextTick()
  const canvas = document.getElementById('page-design-canvas')
  if (!canvas) return
  try {
    const available = printSurfaces(store.dWidgets, ink)
    const ranked = await rankedSurfaces(canvas, ink, available, store.dWidgets)
    if (dropSequence !== sequence || canvasStore.dPage !== page || handDrawnRoot(store.dWidgets, store.dActiveElement?.uuid) !== ink ||
      Math.abs(ink.left - position[0]) > 0.01 || Math.abs(ink.top - position[1]) > 0.01) return
    if (ranked.length && !sameGroup(ranked[0], currentPrintSurface(ink, available))) {
      inkPrintSuggestion.value = { id: ink.uuid, surfaces: ranked }
    }
  } catch {
    // A failed or unreadable image makes automatic placement uncertain. The manual picker remains available.
  }
}
