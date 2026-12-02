import { unzip } from './material-v2/unzip'
import { materialPngHeader, requireStaticMaterialPng, scanMaterialAtlas } from './material-v2/material-archive-png'

export type MaterialV2Box = { x: number; y: number; width: number; height: number }
export type MaterialV2Asset = { path: string; sha256: string }
export type MaterialV2Page = { width: number; height: number; dpi: number }
export type MaterialV2Layer = {
  id: string
  role: 'background' | 'material' | 'frame' | 'subject' | 'typography'
  z: number
  box: MaterialV2Box
  asset: MaterialV2Asset
  photo?: { box: MaterialV2Box; asset: MaterialV2Asset; mask: MaterialV2Asset }
  ink?: { id: 'D01' | 'D02'; source: MaterialV2Asset; target: MaterialV2Box & { angle: number } }
  original?: MaterialV2Asset
  replacementBox?: MaterialV2Box
}
export type MaterialV2Manifest = {
  format: 'tinix-material'
  version: 2
  page: MaterialV2Page
  layers: MaterialV2Layer[]
  sourceSha256?: string
  lockedInputs?: Array<MaterialV2Asset & { id: string }>
}

const MiB = 1024 ** 2
const archiveBytes = 96 * MiB
const entryBytes = 24 * MiB
const manifestBytes = 64 * 1024
const imagePixels = 4 * MiB
const packagePixels = 48 * MiB
const safeAssetName = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,78}\.png$/
const safeId = /^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,94}$/
const frames = ['F01', 'F02', 'F03', 'F04']
const roles: MaterialV2Layer['role'][] = ['background', 'material', 'frame', 'subject', 'typography']

function fail(message: string): never {
  throw new Error('Material v2: ' + message)
}

function object(value: unknown, name: string, required: string[], optional: string[] = []): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('Invalid ' + name)
  const fields = value as Record<string, unknown>
  if (required.some(key => !Object.hasOwn(fields, key)) ||
      Object.keys(fields).some(key => !required.includes(key) && !optional.includes(key))) fail('Invalid fields in ' + name)
  return fields
}

function integer(value: unknown, min: number, max: number, name: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) fail('Invalid ' + name)
  return value
}

function matching(value: unknown, pattern: RegExp, name: string): string {
  if (typeof value !== 'string' || !pattern.test(value)) fail('Invalid ' + name)
  return value
}

function digest(value: unknown, name: string) {
  return matching(value, /^[0-9a-f]{64}$/, name + ' SHA-256')
}

function box(value: unknown, page: MaterialV2Page, name: string): MaterialV2Box {
  const fields = object(value, name, ['x', 'y', 'width', 'height'])
  const x = integer(fields.x, 0, page.width - 1, name + ' x')
  const y = integer(fields.y, 0, page.height - 1, name + ' y')
  return {
    x, y, width: integer(fields.width, 1, page.width - x, name + ' width'),
    height: integer(fields.height, 1, page.height - y, name + ' height'),
  }
}

function fitsInside(inner: MaterialV2Box, outer: MaterialV2Box) {
  return inner.x >= outer.x && inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height
}

function inkTarget(value: unknown, page: MaterialV2Page, placed: MaterialV2Box, name: string) {
  const fields = object(value, name, ['x', 'y', 'width', 'height', 'angle'])
  const target = {
    x: integer(fields.x, 0, page.width, name + ' x'), y: integer(fields.y, 0, page.height, name + ' y'),
    width: integer(fields.width, 1, page.width, name + ' width'),
    height: integer(fields.height, 1, page.height, name + ' height'), angle: fields.angle,
  }
  if (typeof target.angle !== 'number' || !Number.isFinite(target.angle) || Math.abs(target.angle) > 180) fail('Invalid ' + name + ' angle')
  const radians = target.angle * Math.PI / 180
  const halfWidth = (Math.abs(target.width * Math.cos(radians)) + Math.abs(target.height * Math.sin(radians))) / 2
  const halfHeight = (Math.abs(target.width * Math.sin(radians)) + Math.abs(target.height * Math.cos(radians))) / 2
  // Expanded raster rotation and integer-centering can differ at the boundary by two pixels.
  const enclosing = { x: target.x - halfWidth - 2, y: target.y - halfHeight - 2,
    width: 2 * halfWidth + 4, height: 2 * halfHeight + 4 }
  if (!fitsInside(placed, enclosing)) fail('Prepared ink is outside its target geometry: ' + name)
  return { ...target, angle: target.angle }
}

type AssetKind = 'source' | 'rgba' | 'ordinary' | 'ink' | 'mask'
type AssetCheck = MaterialV2Asset & { size?: MaterialV2Box; kind: AssetKind }

function readManifest(raw: unknown) {
  const envelope = raw as { format?: unknown; version?: unknown } | null
  if (envelope?.format !== 'tinix-material' || envelope.version !== 2) fail('Expected tinix-material version 2')
  const fields = object(raw, 'manifest', ['format', 'version', 'page', 'layers'], ['sourceSha256', 'lockedInputs'])
  const pageFields = object(fields.page, 'page', ['width', 'height', 'dpi'])
  if (pageFields.width !== 1800 || pageFields.height !== 1800) {
    fail('Unsupported page profile: Windows QA requires 1800 × 1800 px (decoder ceiling 2048 px)')
  }
  const page = { width: integer(pageFields.width, 1, 2048, 'page width'),
    height: integer(pageFields.height, 1, 2048, 'page height'), dpi: integer(pageFields.dpi, 72, 1200, 'page dpi') }
  const refs = new Map<string, AssetCheck>()
  function ref(value: unknown, name: string, kind: AssetKind, size?: MaterialV2Box): MaterialV2Asset {
    const data = object(value, name, ['path', 'sha256'])
    const path = matching(data.path, safeAssetName, name + ' filename')
    const sha256 = digest(data.sha256, name)
    if (refs.has(path)) fail('PNG referenced twice: ' + path)
    refs.set(path, { path, sha256, kind, size })
    return { path, sha256 }
  }
  if (!Array.isArray(fields.layers) || fields.layers.length < 9 || fields.layers.length > 56) fail('Invalid layer count')
  const orders = new Set<number>()
  const ids = new Set<string>()
  const inkIds = new Set<string>()
  const layers = fields.layers.map((rawLayer): MaterialV2Layer => {
    const data = object(rawLayer, 'layer', ['id', 'role', 'z', 'box', 'asset'], ['photo', 'ink', 'original', 'replacementBox'])
    const id = matching(data.id, /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/, 'layer ID')
    const z = integer(data.z, -10_000, 10_000, id + ' z-order')
    if (ids.has(id) || orders.has(z)) fail('Duplicate layer ID or z-order: ' + id)
    ids.add(id)
    orders.add(z)
    const role = data.role as MaterialV2Layer['role']
    if (!roles.includes(role)) fail('Unsupported role for ' + id)
    if ((role === 'frame') !== frames.includes(id) ||
        (role === 'subject') !== (id === 'SUBJECT') || (role === 'background') !== (id === 'background') ||
        (role === 'typography') !== /^D0[12](?:-|$)/.test(id)) fail('Invalid role/ID combination: ' + id)
    if (Object.hasOwn(data, 'photo') !== (role === 'frame') || Object.hasOwn(data, 'ink') !== (role === 'typography') ||
        Object.hasOwn(data, 'replacementBox') !== (role === 'subject') ||
        (Object.hasOwn(data, 'original') && role !== 'frame' && role !== 'subject')) fail('Invalid role fields: ' + id)
    const placed = box(data.box, page, id + ' box')
    const assetKind = role === 'typography' ? 'ink' : role === 'background' || role === 'subject' ? 'rgba' : 'ordinary'
    const layer: MaterialV2Layer = { id, role, z, box: placed, asset: ref(data.asset, id + ' asset', assetKind, placed) }
    if (role === 'background' && (placed.x !== 0 || placed.y !== 0 || placed.width !== page.width || placed.height !== page.height)) {
      fail('Background must fill the page')
    }
    if (role === 'frame') {
      const photo = object(data.photo, id + ' photo', ['box', 'asset', 'mask'])
      const photoBox = box(photo.box, page, id + ' photo box')
      if (!fitsInside(photoBox, placed)) fail('Photo box extends outside its frame: ' + id)
      layer.photo = { box: photoBox, asset: ref(photo.asset, id + ' photo asset', 'rgba', photoBox),
        mask: ref(photo.mask, id + ' aperture mask', 'mask', photoBox) }
    }
    if (role === 'typography') {
      const ink = object(data.ink, id + ' ink', ['id', 'source', 'target'])
      if ((ink.id !== 'D01' && ink.id !== 'D02') || inkIds.has(ink.id) || id.slice(0, 3) !== ink.id) {
        fail('Unexpected or duplicate typography group: ' + id)
      }
      inkIds.add(ink.id)
      layer.ink = { id: ink.id, source: ref(ink.source, id + ' locked ink source', 'ink'),
        target: inkTarget(ink.target, page, placed, id + ' target') }
    }
    if (role === 'subject') layer.replacementBox = box(data.replacementBox, page, id + ' replacement box')
    if (Object.hasOwn(data, 'original')) layer.original = ref(data.original, id + ' original', 'source')
    return layer
  })
  const ordered = [...layers].sort((left, right) => left.z - right.z)
  const widgetIds = ordered.flatMap(layer => layer.ink ? [layer.ink.id, layer.ink.id + '-ink'] :
    layer.photo ? [layer.id, layer.id + '-photo', layer.id + '-rim'] : [layer.id])
  if (new Set(widgetIds).size !== widgetIds.length) fail('Layer IDs would collide in the editor')
  const subject = ordered.find(layer => layer.role === 'subject')
  const neutral = ordered.find(layer => layer.id === 'SUBJECT-neutral-contact')
  if (ordered[0].role !== 'background' || frames.some(id => !ids.has(id)) || inkIds.size !== 2 ||
      !subject || !neutral || neutral.role !== 'material' || neutral.z >= subject.z || ids.has('SUBJECT-shadow')) {
    fail('Missing layer roles, or invalid background/neutral contact order')
  }
  const manifest: MaterialV2Manifest = { format: 'tinix-material', version: 2, page, layers: ordered }
  if (Object.hasOwn(fields, 'sourceSha256')) manifest.sourceSha256 = digest(fields.sourceSha256, 'source')
  if (Object.hasOwn(fields, 'lockedInputs')) {
    if (!Array.isArray(fields.lockedInputs) || fields.lockedInputs.length < 1 || fields.lockedInputs.length > 16) {
      fail('Invalid locked source count')
    }
    const sourceIds = new Set<string>()
    manifest.lockedInputs = fields.lockedInputs.map(value => {
      const record = object(value, 'locked input', ['id', 'path', 'sha256'])
      const id = matching(record.id, safeId, 'locked input ID')
      if (sourceIds.has(id)) fail('Duplicate locked input: ' + id)
      sourceIds.add(id)
      return { id, ...ref({ path: record.path, sha256: record.sha256 }, id, 'source') }
    })
  }
  return { manifest, refs }
}

// Match the existing region reader's 8-neighbor threshold and significant island area.
// Consume only a scratch alpha plane, never the original asset bytes.
function significantComponents(alpha: Uint8Array, width: number, height: number) {
  const queue = new Uint32Array(alpha.length)
  let components = 0
  for (let index = 0; index < alpha.length; index++) {
    if (alpha[index] < 4) continue
    let tail = 1
    queue[0] = index
    alpha[index] = 0
    for (let head = 0; head < tail; head++) {
      const pixel = queue[head]
      const x = pixel % width
      const y = Math.floor(pixel / width)
      for (let row = Math.max(0, y - 1); row <= Math.min(y + 1, height - 1); row++) {
        for (let column = Math.max(0, x - 1); column <= Math.min(x + 1, width - 1); column++) {
          const neighbor = row * width + column
          if (alpha[neighbor] < 4) continue
          alpha[neighbor] = 0
          queue[tail++] = neighbor
        }
      }
    }
    if (tail >= 16 && ++components === 2) return components
  }
  return components
}

export async function readMaterialV2(file: File): Promise<{ manifest: MaterialV2Manifest; assets: Map<string, Blob> }> {
  if (!file.size || file.size > archiveBytes) fail('ZIP exceeds ingestion budget')
  const entries = await unzip(file, { entries: 96, directoryBytes: manifestBytes, expandedBytes: archiveBytes })
  const byName = new Map(entries.map(entry => [entry.name, entry]))
  const index = byName.get('manifest.json')
  if (!index || byName.has('layout.json')) fail('Expected manifest.json and v2 PNGs; use the v1 import for layout.json packages')
  let raw: unknown
  try {
    raw = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await (await index.blob(manifestBytes)).arrayBuffer()))
  } catch (error) {
    fail('Invalid manifest.json: ' + (error as Error).message)
  }
  const { manifest, refs } = readManifest(raw)
  if (refs.size + 1 !== byName.size || [...refs.keys()].some(path => !byName.has(path))) {
    fail('ZIP member list differs from manifest references')
  }
  const assets = new Map<string, Blob>()
  let cumulativePixels = 0
  for (const [path, check] of refs) {
    try {
      const entry = byName.get(path)!
      const blob = new Blob([await entry.blob(entryBytes)], { type: 'image/png' })
      const actual = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))
      if (Array.from(actual, byte => byte.toString(16).padStart(2, '0')).join('') !== check.sha256) {
        throw new Error('SHA-256 mismatch')
      }
      const size = await materialPngHeader(blob)
      const count = size.width * size.height
      cumulativePixels += count
      if (count > imagePixels || cumulativePixels > packagePixels) throw new Error('PNG exceeds pixel budget')
      if (check.size && (size.width !== check.size.width || size.height !== check.size.height)) {
        throw new Error('PNG dimensions differ from placement')
      }
      if (check.kind === 'source') {
        await requireStaticMaterialPng(blob)
        const decoded = await createImageBitmap(blob)
        try {
          if (decoded.width !== size.width || decoded.height !== size.height) throw new Error('Invalid source PNG dimensions')
        } finally {
          decoded.close()
        }
      } else {
        const checkAlpha = check.kind === 'ink' || check.kind === 'ordinary' || check.kind === 'mask'
        const alpha = checkAlpha ? new Uint8Array(count) : undefined
        await scanMaterialAtlas(blob, size, (data, y) => {
          if (!alpha) return
          for (let x = 0; x < size.width; x++) alpha[y * size.width + x] = data[x * 4 + 3]
        })
        if (alpha && check.kind === 'mask' && (!alpha.some(value => value === 0) || !alpha.some(value => value === 255))) {
          throw new Error('Invalid aperture mask')
        }
        if (alpha && (check.kind === 'ink' || check.kind === 'ordinary')) {
          const parts = significantComponents(alpha, size.width, size.height)
          if (check.kind === 'ordinary' && parts !== 1) throw new Error('Ordinary material requires one connected alpha region')
          if (check.kind === 'ink' && parts < 2) throw new Error('Typography requires distinct alpha regions')
        }
      }
      assets.set(path, blob)
    } catch (error) {
      fail(path + ': ' + (error as Error).message)
    }
  }
  return { manifest, assets }
}
