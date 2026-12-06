/** [TINIX] Assembly marks are rasterized into the print images after Draw has rendered. */
import { Pt, distToSegment } from './cutPaths'
import { CutPiece, contourBounds, insetRegion } from './printCutGeometry'
import { MARK, markCorners, PrintUnit } from '../../../src/utils/tinix/collage-print'

type Layout = { global: { width: number; height: number }; layers: any[] }
export type AssemblyRow = { number: string; unitId: string; name: string; sheet: number; warnings: string[] }
type AssemblyGuide = { rows: AssemblyRow[]; overlays: Array<Buffer | undefined> }
const guideInsetMm = 2

function distance(point: Pt, paths: Pt[][]): number {
  const [x, y] = point
  let inside = false, nearest = Infinity
  for (const path of paths) {
    for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
      const a = path[j], b = path[i]
      if ((a[1] > y) !== (b[1] > y) && x < a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1])) inside = !inside
      nearest = Math.min(nearest, distToSegment(point, a, b))
    }
  }
  return inside ? nearest : -nearest
}

function badge(point: Pt, token: string, radius: number, scale: number): string {
  const [x, y] = point
  return '<circle cx="' + x + '" cy="' + y + '" r="' + radius +
    '" fill="#fff3d6" stroke="#182842" stroke-width="' + 0.12 * scale + '"/>' +
    '<text x="' + x + '" y="' + (y + 0.55 * scale) + '" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="' +
    1.55 * scale + '" fill="#182842">' + token + '</text>'
}

function dashed(paths: Pt[][], scale: number): string {
  const path = paths.map(loop => 'M' + loop.map(p => p.map(n => n.toFixed(4)).join(' ')).join(' L') + ' Z').join(' ')
  const dash = ' stroke-dasharray="' + 2.1 * scale + ' ' + 1.3 * scale + '"'
  return '<path d="' + path + '" fill="none" stroke="#29303f" stroke-width="' + 0.27 * scale + '"' + dash + '/>' +
    '<path d="' + path + '" fill="none" stroke="#fff3d6" stroke-width="' + 0.10 * scale + '"' + dash + '/>'
}

export function buildAssemblyGuide(layouts: Layout[], units: PrintUnit[], pieces: CutPiece[], dpi: number): AssemblyGuide {
  const scale = dpi / 25.4
  const rows: AssemblyRow[] = []
  const layers = new Map(layouts[layouts.length - 1].layers.map((layer, index) => [String(layer.uuid), {layer, index}]))
  const unitMap = new Map(units.map(unit => [unit.id, unit]))
  const order = (piece: CutPiece) => Math.min(...unitMap.get(piece.placement.unitId)!.ids.map(id => layers.get(id)!.index))
  const drawings: string[][] = layouts.map(() => [])
  const labels: string[][] = layouts.map(() => [])
  const centers: Pt[][] = layouts.map(() => [])
  const obstacles = layouts.map((layout, index) => pieces.filter(piece => piece.placement.sheet + 1 === index).flatMap(piece => piece.outlines))
  const marks = layouts.map(layout => layout.layers.some(layer => layer.printMark)
    ? markCorners(layout.global.width, layout.global.height, dpi) : [])
  const covered: Pt[][][] = []
  const count = pieces.reduce((sum, piece) => sum + piece.regions.length, 0)
  const digits = Math.max(2, String(count).length)
  const radius = Math.max(1.35, 0.49 * digits) * scale
  const clearance = radius + 0.25 * scale
  function room(point: Pt, index: number): boolean {
    const [x, y] = point
    const {width, height} = layouts[index].global
    return x >= clearance && y >= clearance && x <= width - clearance && y <= height - clearance &&
      centers[index].every(([cx, cy]) => Math.hypot(x - cx, y - cy) >= 2 * clearance)
  }

  for (const piece of [...pieces].sort((a,b) => order(a) - order(b))) {
    const {placement, regions} = piece
    const sheet = placement.sheet + 1
    const unit = unitMap.get(placement.unitId)!
    // Packing translates already-rotated artwork. Invert exactly the translation used by Draw.
    const original = layers.get(unit.ids[0])!.layer
    const printed = layouts[sheet].layers.find(layer => layer.uuid === original.uuid)
    const dx = original.left - printed.left, dy = original.top - printed.top
    for (const region of regions) {
      const row: AssemblyRow = {number: String(rows.length + 1).padStart(digits, '0'), unitId: unit.id, name: unit.name, sheet, warnings: []}
      rows.push(row)
      const final = region.map(path => path.map(([x,y]): Pt => [x + dx, y + dy]))
      const guides = insetRegion(final, guideInsetMm, scale)
      if (!guides.length) row.warnings.push('Mảnh quá hẹp để vẽ nét đứt lùi 2 mm.')
      else drawings[0].push(dashed(guides.flat(), scale))
      let anchor: Pt | undefined
      let best = -Infinity
      for (const area of guides) {
        const {left, top, right, bottom} = contourBounds(area[0])
        const step = Math.max(0.5 * scale, Math.max(right - left, bottom - top) / 66)
        for (let y = top + step / 2; y < bottom; y += step) {
          for (let x = left + step / 2; x < right; x += step) {
            const point: Pt = [x, y]
            if (!room(point, 0)) continue
            const margin = distance(point, area)
            if (margin < clearance) continue
            const visible = covered.every(previous => distance(point, previous) <= -clearance)
            const score = margin + (visible ? 2 * Math.max(layouts[0].global.width, layouts[0].global.height) : 0)
            if (score > best) { anchor = point; best = score }
          }
        }
      }
      if (anchor) {
        centers[0].push(anchor)
        labels[0].push(badge(anchor, row.number, radius, scale))
      } else if (guides.length) row.warnings.push('Không đủ chỗ đặt số trong vùng mảnh sẽ che trên tờ nền.')
      covered.push(final)

      const {left, top, right, bottom} = contourBounds(region[0])
      const sides: Pt[] = []
      // Check the actual uncut outlines as well as registration strokes and nearby numbers.
      for (const gap of [0.45, 1.2, 2.2]) {
        const pad = radius + gap * scale
        for (const side of [top - pad, bottom + pad]) {
          const step = Math.max(scale * 0.8, (right - left) / 40)
          for (let x = left + radius; x <= right; x += step) sides.push([x, side])
        }
        for (const side of [right + pad, left - pad]) {
          const step = Math.max(scale * 0.8, (bottom - top) / 40)
          for (let y = top + radius; y <= bottom; y += step) sides.push([side, y])
        }
      }
      const label = sides.find(point => room(point, sheet) &&
        obstacles[sheet].every(path => distance(point, [path]) <= -clearance) &&
        marks[sheet].every(mark => {
          const origin: Pt = [mark.x, mark.y]
          return Math.min(distToSegment(point, origin, [mark.x + mark.arm * mark.dx, mark.y]),
            distToSegment(point, origin, [mark.x, mark.y + mark.arm * mark.dy])) > clearance + MARK.strokeMm * scale
        }))
      if (label) {
        centers[sheet].push(label)
        labels[sheet].push(badge(label, row.number, radius, scale))
      } else row.warnings.push('Không đủ chỗ đặt số cạnh mảnh trên tờ cắt.')
    }
  }
  return {rows, overlays: layouts.map(({global:{width,height}}, index) => {
    const items = drawings[index].concat(labels[index])
    if (items.length) return Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '">' + items.join('') + '</svg>')
    return undefined
  })}
}
