/** [TINIX] Polygon offsets operate on the same 1:1 geometry that is sent to the cutter. */
import { CutSvgOptions, Pt, polygonArea, traceCutContours } from './cutPaths'
import type { PrintPlacement } from '../../../src/utils/tinix/collage-print'

const clipper = require('clipper-lib')
const precision = 1000 // integer units per mm, also the precision of the SVG
type IntPoint = { X: number; Y: number }
type Node = { Contour(): IntPoint[]; Childs(): Node[] }
type Region = Pt[][] // outer contour followed by its direct holes
export type CutPiece = { placement: PrintPlacement; regions: Region[]; outlines: Pt[][] }

function integerPaths(paths: Pt[][], pixelsPerMm: number): IntPoint[][] {
  return paths.map(path => path.map(([x,y]) => ({
    X: Math.round(x * precision / pixelsPerMm),
    Y: Math.round(y * precision / pixelsPerMm),
  })))
}

function polygonRegions(tree: Node, pixelsPerMm: number): Region[] {
  const pixels = (path: IntPoint[]): Pt[] => path.map(({X,Y}) => [X * pixelsPerMm / precision, Y * pixelsPerMm / precision])
  return tree.Childs().flatMap(outer => {
    const holes = outer.Childs()
    return [[pixels(outer.Contour()), ...holes.map(hole => pixels(hole.Contour()))],
      ...holes.flatMap(hole => polygonRegions(hole, pixelsPerMm))]
  })
}

function normalize(paths: Pt[][], pixelsPerMm: number): Region[] {
  const subject = new clipper.Clipper(clipper.Clipper.ioStrictlySimple)
  subject.AddPaths(integerPaths(paths, pixelsPerMm), clipper.PolyType.ptSubject, true)
  const tree = new clipper.PolyTree()
  subject.Execute(clipper.ClipType.ctUnion, tree, clipper.PolyFillType.pftEvenOdd, clipper.PolyFillType.pftEvenOdd)
  return polygonRegions(tree, pixelsPerMm)
}

export function insetRegion(region: Region, mm: number, pixelsPerMm: number): Region[] {
  if (mm === 0) return [region]
  const offset = new clipper.ClipperOffset(2, 5) // round joins, 0.005 mm arc tolerance
  offset.AddPaths(integerPaths(region, pixelsPerMm), clipper.JoinType.jtRound, clipper.EndType.etClosedPolygon)
  const tree = new clipper.PolyTree()
  offset.Execute(tree, -mm * precision)
  return polygonRegions(tree, pixelsPerMm)
}

function validRegion(region: Region): boolean {
  return region.every(path => path.length >= 3 && Math.abs(polygonArea(path)) > 0 &&
    new Set(path.map(point => point.join(','))).size === path.length)
}

function insideContour([x,y]: Pt, path: Pt[]): boolean {
  let inside = false
  for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
    const [ax, ay] = path[j], [bx, by] = path[i]
    if ((ay > y) !== (by > y) && x < ax + (y - ay) * (bx - ax) / (by - ay)) inside = !inside
  }
  return inside
}

export function contourBounds(path: Pt[]) {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
  for (const [x, y] of path) {
    left = Math.min(x, left); top = Math.min(y, top)
    right = Math.max(x, right); bottom = Math.max(y, bottom)
  }
  return {left, top, right, bottom}
}

function splitByPlacement(contours: Pt[][], placements: PrintPlacement[]): Map<PrintPlacement, Pt[][]> {
  const assigned = new Map(placements.map(p => [p, [] as Pt[][]]))
  for (const path of contours) {
    const {left, top, right, bottom} = contourBounds(path)
    const owner = placements.find(p => left >= p.x && top >= p.y && right <= p.x + p.width && bottom <= p.y + p.height) ||
      placements.find(p => left >= p.x - 6 && top >= p.y - 6 && right <= p.x + p.width + 6 && bottom <= p.y + p.height + 6)
    if (!owner) {
      const nearest = placements.reduce((best, p) => {
        const distance = (entry: PrintPlacement) => Math.hypot((left + right) / 2 - entry.x - entry.width / 2, (top + bottom) / 2 - entry.y - entry.height / 2)
        return distance(p) < distance(best) ? p : best
      })
      throw new Error('Đường bao vượt vùng xếp của mảnh ' + nearest.unitId + '. Hãy kiểm tra nhóm in và tăng khoảng cách giữa các mảnh.')
    }
    assigned.get(owner)!.push(path)
  }
  return assigned
}

// [TINIX] Trace and normalize once in sheet pixels, before applying the export inset.
export function buildOriginalCutPieces(
  options: CutSvgOptions, placements: PrintPlacement[], names: ReadonlyMap<string, string>,
): CutPiece[] {
  const pixelsPerMm = options.dpi / 25.4
  const original = splitByPlacement(traceCutContours(options, true), placements)
  return placements.map(placement => {
    const name = names.get(placement.unitId) || placement.unitId
    const outlines = original.get(placement)!
    const regions = normalize(outlines, pixelsPerMm).sort((a, b) => {
      const first = contourBounds(a[0]), second = contourBounds(b[0])
      return first.top - second.top || first.left - second.left || Math.abs(polygonArea(b[0])) - Math.abs(polygonArea(a[0]))
    })
    if (!regions.length) throw new Error('Không dò được đường bao của mảnh “' + name + '”. Hãy kiểm tra nhóm in và hình in.')
    return {placement, outlines, regions}
  })
}

// [TINIX] Each export receives new final geometry while the original remains reusable.
export function offsetCutPieces(
  original: CutPiece[], dpi: number, inset: number | Map<PrintPlacement, Pt[][]>,
  names: ReadonlyMap<string, string>,
): CutPiece[] {
  const pixelsPerMm = dpi / 25.4
  return original.map(piece => {
    const {placement, regions} = piece
    const name = names.get(placement.unitId) || placement.unitId
    const legacyRegions = typeof inset === 'number' ? undefined : normalize(inset.get(placement)!, pixelsPerMm)
    const offsetError = () => new Error('Khoảng lùi làm mất, tách hoặc đổi đường cắt của mảnh “' + name + '”. Hãy giảm khoảng lùi đường cắt SVG.')
    const finalRegions = regions.map(region => {
      const result = typeof inset === 'number' ? insetRegion(region, inset, pixelsPerMm) :
        legacyRegions!.filter(candidate => insideContour(candidate[0][0], region[0]) &&
          !region.slice(1).some(hole => insideContour(candidate[0][0], hole)))
      if (result.length !== 1 || result[0].length !== region.length || !validRegion(result[0])) throw offsetError()
      return result[0]
    })
    if (legacyRegions && legacyRegions.length !== finalRegions.length) throw offsetError()
    return {...piece, regions: finalRegions}
  })
}


// [TINIX] Blank inset retains the original per-piece legacy tracing behavior.
export function buildCutPieces(
  options: CutSvgOptions, placements: PrintPlacement[], inset: number | undefined,
  names: ReadonlyMap<string, string>, original = buildOriginalCutPieces(options, placements, names),
): CutPiece[] {
  return offsetCutPieces(original, options.dpi, inset === undefined ?
    splitByPlacement(traceCutContours(options), placements) : inset, names)
}
