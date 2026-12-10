// [TINIX] CSS hit-tests raster boxes, including transparent pixels. Resolve a
// double-click through a transparent sibling only when the photo mask contains it.
import { canEditPhoto } from './photo-frame'
import type { TdWidgetData } from '@/store/design/widget'

type Point = Pick<DOMPoint, 'x' | 'y'>
const maskImages = new WeakMap<HTMLElement, { src: string; image: HTMLImageElement }>()

// [TINIX] Share the canvas-to-screen geometry with print-surface alpha sampling.
export function screenMatrix(el: HTMLElement, canvas: HTMLElement) {
  let transform = new DOMMatrix()
  for (let node: HTMLElement | null = el; node; node = node.parentElement) {
    const style = getComputedStyle(node).transform
    if (style !== 'none') transform = new DOMMatrix(style).multiply(transform)
    if (node === canvas) break
  }
  const bounds = el.getBoundingClientRect()
  // Each affine transform sends the box center to the center of its screen bounds.
  return new DOMMatrix([transform.a, transform.b, transform.c, transform.d,
    (bounds.left + bounds.right) / 2, (bounds.top + bounds.bottom) / 2,
  ]).translate(-el.offsetWidth / 2, -el.offsetHeight / 2)
}

function localPoint(el: HTMLElement, screen: Point, canvas: HTMLElement) {
  return screenMatrix(el, canvas).inverse().transformPoint(new DOMPoint(screen.x, screen.y))
}

function rasterAlpha(img: HTMLImageElement, u: number, v: number) {
  if (!Number.isFinite(u) || !Number.isFinite(v) || !img.complete || !img.naturalWidth || !img.naturalHeight) return undefined
  if (u < 0 || v < 0 || u >= 1 || v >= 1) return 0
  const surface = document.createElement('canvas')
  surface.width = surface.height = 1
  const ctx = surface.getContext('2d', { willReadFrequently: true })
  if (!ctx) return undefined
  try {
    ctx.drawImage(img, Math.floor(u * img.naturalWidth), Math.floor(v * img.naturalHeight), 1, 1, 0, 0, 1, 1)
    return ctx.getImageData(0, 0, 1, 1).data[3]
  } catch {
    // Cross-origin or undecodable images must still block an uncertain click.
    return undefined
  }
}

function transparentPaperAt(layer: HTMLElement, screen: Point, canvas: HTMLElement) {
  const img = layer.querySelector<HTMLImageElement>('img.target')
  if (!img || getComputedStyle(img).objectFit !== 'fill') return false
  const surface = img.closest<HTMLElement>('.img__box')
  if (!surface || surface.classList.contains('mask')) return false
  const clip = localPoint(surface, screen, canvas)
  if (clip.x < 0 || clip.y < 0 || clip.x >= surface.offsetWidth || clip.y >= surface.offsetHeight) return true
  const location = localPoint(img, screen, canvas)
  return rasterAlpha(img, location.x / img.offsetWidth, location.y / img.offsetHeight) === 0
}

async function insidePhotoMask(layer: HTMLElement, src: string, screen: Point, canvas: HTMLElement) {
  const box = layer.querySelector<HTMLElement>('.img__box.mask')
  if (!box) return false
  let cached = maskImages.get(box)
  if (!cached || cached.src !== src) {
    const image = new Image()
    image.src = src
    cached = { src, image }
    maskImages.set(box, cached)
  }
  try {
    await cached.image.decode()
  } catch {
    return false
  }
  if (!box.isConnected || maskImages.get(box) !== cached) return false
  const location = localPoint(box, screen, canvas)
  return (rasterAlpha(cached.image, location.x / box.offsetWidth, location.y / box.offsetHeight) ?? 0) > 0
}

export async function photoBehindTransparentPaper(canvas: HTMLElement, screen: Point, widgets: TdWidgetData[]) {
  const seen = new Set<HTMLElement>()
  const byId = new Map(widgets.map(widget => [widget.uuid, widget]))
  let paperParent: string | undefined
  for (const hit of document.elementsFromPoint(screen.x, screen.y)) {
    const element = hit.closest<HTMLElement>('.layer[data-uuid]')
    if (!element || !canvas.contains(element) || seen.has(element)) continue
    seen.add(element)
    const widget = byId.get(element.dataset.uuid || '')
    if (widget?.type !== 'w-image' || widget.parent === '-1' || widget.hidden || widget.lock) return
    if (paperParent && widget.parent !== paperParent) return
    if (widget.slot && widget.mask && canEditPhoto(widget)) {
      if (paperParent && await insidePhotoMask(element, widget.mask, screen, canvas)) return widget.uuid
      return
    }
    if (widget.slot || !transparentPaperAt(element, screen, canvas)) return
    paperParent = widget.parent
  }
}
