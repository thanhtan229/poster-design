import { unzip } from './material-v2/unzip'
import { materialPngHeader, requireStaticMaterialPng, scanMaterialAtlas } from './material-v2/material-archive-png'
import { MAX_STICKER_MM, type StickerPreset } from './sticker-style'

export type MaterialV2Box = { x: number; y: number; width: number; height: number }
export type MaterialV2Asset = { path: string; sha256: string }
export type MaterialV2Page = { width: number; height: number; dpi: number }
// [TINIX] Plain text and bounded typography parameters, never arbitrary widget JSON.
export type MaterialV2LiveText = {
  text: string; family: string; fontSha256: string; left: number; top: number; width: number; height: number
  fontStyle?: string
  fontSize: number; fontWeight: number; lineHeight: number; rotate: number; color: string; textAlign: 'left' | 'center' | 'right'
}
export type MaterialV2Layer = {
  id: string
  role: 'background' | 'material' | 'frame' | 'subject' | 'typography' | 'mounted-photo'
  z: number
  box: MaterialV2Box
  asset: MaterialV2Asset
  // [TINIX] A mounted photo owns its crop independently of the solid paper backing.
  backingId?: string
  photoMask?: MaterialV2Asset
  previewOnly?: true
  liveText?: MaterialV2LiveText
  photo?: { box: MaterialV2Box; asset: MaterialV2Asset; mask: MaterialV2Asset; original?: MaterialV2Asset }
  ink?: { id: string; source: MaterialV2Asset; target: MaterialV2Box & { angle: number } }
  original?: MaterialV2Asset
  replacementBox?: MaterialV2Box
  borderMm?: number
  subjectBorder?: StickerPreset
  subjectSampleOf?: string
  printRole?: 'base' | 'raised'
  printGroup?: string
  cutOuterOnly?: boolean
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
const layerId = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/
const roles: MaterialV2Layer['role'][] = ['background', 'material', 'frame', 'subject', 'typography', 'mounted-photo']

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

// [TINIX] The border preset applies to future replacements of the prepared art.
function readSubjectBorder(value: unknown): StickerPreset {
  const { style, mm, color } = object(value, 'subjectBorder', ['style', 'mm', 'color'])
  if (style !== 'none' && style !== 'solid' && style !== 'cotton') fail('Invalid subjectBorder style')
  if (typeof mm !== 'number' || !Number.isFinite(mm) || mm < 0 || mm > MAX_STICKER_MM ||
      (style === 'none') !== (mm === 0)) fail('Invalid subjectBorder mm')
  return { style, mm, color: matching(color, /^#[0-9a-f]{6}$/i, 'subjectBorder color').toLowerCase() }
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
  const { x, y } = fields
  if (typeof x !== 'number' || !Number.isFinite(x) || x < 0 || x > page.width ||
      typeof y !== 'number' || !Number.isFinite(y) || y < 0 || y > page.height) fail('Invalid ' + name + ' center')
  const target = {
    x, y,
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

// [TINIX] Live text uses the declared layer rectangle and a bounded editor rotation.
function readFontStyle(value: unknown, id: string): string {
  if (value === 'normal' || value === 'italic') return value
  const style = matching(value, /^oblique [+-]?(?:[0-9]{1,2}(?:\.[0-9]+)?|\.[0-9]+)deg$/, id + ' fontStyle')
  if (!style.endsWith('deg') || style.length > 48 || Math.abs(Number(style.slice(8, -3))) > 90) fail('Invalid ' + id + ' fontStyle')
  return style
}

function readLiveText(value: unknown, id: string, placed: MaterialV2Box): MaterialV2LiveText {
  const t = object(value, id + ' live text',
    ['text', 'family', 'fontSha256', 'left', 'top', 'width', 'height', 'fontSize', 'fontWeight', 'lineHeight', 'rotate', 'color', 'textAlign'], ['fontStyle'])
  if (typeof t.text !== 'string' || !t.text.trim() || t.text.length > 2048 || /[<>]/.test(t.text)) {
    fail('Invalid plain live text: ' + id)
  }
  if (typeof t.left !== 'number' || typeof t.top !== 'number' ||
      t.left < placed.x || t.left >= placed.x + 1 || t.top < placed.y || t.top >= placed.y + 1 ||
      typeof t.width !== 'number' || typeof t.height !== 'number' || t.width < 1 || t.height < 1 ||
      Math.ceil(t.left + t.width) !== placed.x + placed.width ||
      Math.ceil(t.top + t.height) !== placed.y + placed.height) {
    fail('Live text geometry differs from its layer: ' + id)
  }
  const real = (key: string, min: number, max: number) => {
    const number = t[key]
    if (typeof number !== 'number' || !Number.isFinite(number) || number < min || number > max) fail('Invalid ' + id + ' ' + key)
    return number
  }
  const textAlign = t.textAlign
  if (textAlign !== 'left' && textAlign !== 'center' && textAlign !== 'right') fail('Invalid live text alignment: ' + id)
  return {
    text: t.text, family: matching(t.family, /^[\p{L}\p{N} _-]{1,80}$/u, id + ' family'),
    fontSha256: digest(t.fontSha256, id + ' font'),
    left: t.left, top: t.top, width: t.width, height: t.height,
    ...(Object.hasOwn(t, 'fontStyle') ? { fontStyle: readFontStyle(t.fontStyle, id) } : {}),
    fontSize: real('fontSize', 4, 512), fontWeight: integer(t.fontWeight, 100, 900, id + ' weight'),
    lineHeight: real('lineHeight', 0.7, 3), rotate: real('rotate', -180, 180),
    color: matching(t.color, /^#[0-9a-fA-F]{6}$/, id + ' color'), textAlign,
  }
}

type AssetKind = 'source' | 'rgba' | 'ordinary' | 'ink' | 'mask'
type AssetCheck = MaterialV2Asset & { size?: MaterialV2Box; kind: AssetKind }

function readManifest(raw: unknown) {
  const envelope = raw as { format?: unknown; version?: unknown } | null
  if (envelope?.format !== 'tinix-material' || envelope.version !== 2) fail('Expected tinix-material version 2')
  const fields = object(raw, 'manifest', ['format', 'version', 'page', 'layers'], ['sourceSha256', 'lockedInputs'])
  const pageFields = object(fields.page, 'page', ['width', 'height', 'dpi'])
  const page = { width: integer(pageFields.width, 1, 2048, 'page width (maximum 2048 px)'),
    height: integer(pageFields.height, 1, 2048, 'page height (maximum 2048 px)'), dpi: integer(pageFields.dpi, 36, 1200, 'page dpi') }
  const refs = new Map<string, AssetCheck>()
  function ref(value: unknown, name: string, kind: AssetKind, size?: MaterialV2Box): MaterialV2Asset {
    const data = object(value, name, ['path', 'sha256'])
    const path = matching(data.path, safeAssetName, name + ' filename')
    const sha256 = digest(data.sha256, name)
    if (refs.has(path)) fail('PNG referenced twice: ' + path)
    refs.set(path, { path, sha256, kind, size })
    return { path, sha256 }
  }
  if (!Array.isArray(fields.layers) || !fields.layers.length) fail('At least one background layer is required')
  const orders = new Set<number>()
  const ids = new Set<string>()
  const inkIds = new Set<string>()
  const layers = fields.layers.map((rawLayer): MaterialV2Layer => {
    const data = object(rawLayer, 'layer', ['id', 'role', 'z', 'box', 'asset'],
      ['photo', 'ink', 'original', 'replacementBox', 'borderMm', 'subjectBorder', 'subjectSampleOf',
        'printRole', 'backingId', 'photoMask', 'previewOnly', 'liveText', 'printGroup', 'cutOuterOnly'])
    const id = matching(data.id, layerId, 'layer ID')
    const z = integer(data.z, Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, id + ' z-order')
    if (ids.has(id) || orders.has(z)) fail('Duplicate layer ID or z-order: ' + id)
    ids.add(id)
    orders.add(z)
    const role = data.role as MaterialV2Layer['role']
    if (!roles.includes(role)) fail('Unsupported role for ' + id)
    if (Object.hasOwn(data, 'photo') !== (role === 'frame') || Object.hasOwn(data, 'ink') !== (role === 'typography') ||
        Object.hasOwn(data, 'replacementBox') !== (role === 'subject') ||
        ((Object.hasOwn(data, 'borderMm') || Object.hasOwn(data, 'subjectBorder')) && role !== 'subject') ||
        (Object.hasOwn(data, 'original') && role === 'background') ||
        Object.hasOwn(data, 'backingId') !== (role === 'mounted-photo') ||
        Object.hasOwn(data, 'photoMask') !== (role === 'mounted-photo')) fail('Invalid role fields: ' + id)
    const placed = box(data.box, page, id + ' box')
    const assetKind = role === 'typography' ? 'ink' : role === 'background' || role === 'subject' || role === 'mounted-photo' || data.previewOnly === true ? 'rgba' : 'ordinary'
    const layer: MaterialV2Layer = { id, role, z, box: placed, asset: ref(data.asset, id + ' asset', assetKind, placed) }
    if (Object.hasOwn(data, 'liveText')) {
      if (role !== 'typography') fail('Live text must be a typography layer: ' + id)
      layer.liveText = readLiveText(data.liveText, id, placed)
    }
    // [TINIX] Simulated shadows remain available in Draw without becoming cut pieces.
    if (Object.hasOwn(data, 'previewOnly')) {
      if (role !== 'material' || data.previewOnly !== true) fail('Invalid preview-only material: ' + id)
      layer.previewOnly = true
    }
    if (Object.hasOwn(data, 'printRole')) {
      if (data.printRole !== 'base' && data.printRole !== 'raised') fail('Invalid print role: ' + id)
      layer.printRole = data.printRole
    }
    // [TINIX] Print metadata attaches to independent editor layers, never to the background or preview effects.
    if (Object.hasOwn(data, 'printGroup')) {
      const group = matching(data.printGroup, /^[A-Za-z0-9_-]{1,80}(?![\s\S])/, id + ' printGroup')
      if (role === 'background' || layer.previewOnly) fail('Invalid ' + id + ' printGroup')
      layer.printGroup = group
    }
    if (Object.hasOwn(data, 'cutOuterOnly')) {
      if (typeof data.cutOuterOnly !== 'boolean' || role === 'background' || layer.previewOnly) fail('Invalid ' + id + ' cutOuterOnly')
      layer.cutOuterOnly = data.cutOuterOnly
    }
    if (Object.hasOwn(data, 'subjectSampleOf')) {
      if (role !== 'material' && role !== 'typography') fail('Invalid sample-dependent role: ' + id)
      layer.subjectSampleOf = matching(data.subjectSampleOf, layerId, id + ' subjectSampleOf')
    }
    if (role === 'background' && (placed.x !== 0 || placed.y !== 0 || placed.width !== page.width || placed.height !== page.height)) {
      fail('Background must fill the page')
    }
    if (role === 'frame') {
      const photo = object(data.photo, id + ' photo', ['box', 'asset', 'mask'], ['original'])
      const photoBox = box(photo.box, page, id + ' photo box')
      if (!fitsInside(photoBox, placed)) fail('Photo box extends outside its frame: ' + id)
      layer.photo = { box: photoBox, asset: ref(photo.asset, id + ' photo asset', 'rgba', photoBox),
        mask: ref(photo.mask, id + ' aperture mask', 'mask', photoBox) }
      if (Object.hasOwn(photo, 'original')) layer.photo.original = ref(photo.original, id + ' original photo', 'source')
    }
    if (role === 'mounted-photo') {
      layer.backingId = matching(data.backingId, layerId, id + ' backing ID')
      layer.photoMask = ref(data.photoMask, id + ' crop mask', 'mask', placed)
    }
    if (role === 'typography') {
      const ink = object(data.ink, id + ' ink', ['id', 'source', 'target'])
      const groupId = matching(ink.id, layerId, id + ' typography group ID')
      if (inkIds.has(groupId)) fail('Duplicate typography group: ' + groupId)
      inkIds.add(groupId)
      layer.ink = { id: groupId, source: ref(ink.source, id + ' locked ink source', 'ink'),
        target: inkTarget(ink.target, page, placed, id + ' target') }
    }
    if (role === 'subject') {
      layer.replacementBox = box(data.replacementBox, page, id + ' replacement box')
      if (Object.hasOwn(data, 'borderMm')) {
        if (typeof data.borderMm !== 'number' || !Number.isFinite(data.borderMm) || data.borderMm < 0 || data.borderMm > MAX_STICKER_MM) {
          fail('Invalid subject borderMm')
        }
        layer.borderMm = data.borderMm
      }
      if (Object.hasOwn(data, 'subjectBorder')) {
        layer.subjectBorder = readSubjectBorder(data.subjectBorder)
        if (layer.borderMm !== undefined && layer.borderMm !== layer.subjectBorder.mm) fail('Conflicting subject border widths')
      }
    }
    if (Object.hasOwn(data, 'original')) layer.original = ref(data.original, id + ' original', 'source')
    return layer
  })
  const ordered = [...layers].sort((left, right) => left.z - right.z)
  const subject = ordered.find(layer => layer.role === 'subject')
  for (const layer of ordered) {
    if (!layer.subjectSampleOf) continue
    if (layer.subjectSampleOf !== subject?.id) fail('Unknown sample subject: ' + layer.id)
    if (!layer.previewOnly && (subject.printRole !== 'raised' || layer.printRole !== 'raised' ||
        layer.printGroup !== (subject.printGroup ?? subject.id))) fail('Sample ink must print on its subject: ' + layer.id)
  }
  const usedBackings = new Set<string>()
  for (const layer of ordered) {
    if (layer.role !== 'mounted-photo') continue
    const backing = ordered.find(row => row.id === layer.backingId)
    if (!backing || backing.role !== 'material' || backing.previewOnly || usedBackings.has(backing.id) ||
        backing.z >= layer.z || !fitsInside(layer.box, backing.box)) {
      fail('Mounted photo requires a separate backing below it: ' + layer.id)
    }
    usedBackings.add(backing.id)
  }
  const widgetIds = ordered.flatMap(layer => layer.liveText ? [layer.id] : layer.ink ? [layer.ink.id, layer.ink.id + '-ink'] :
    layer.photo ? [layer.id, layer.id + '-photo', layer.id + '-rim'] : [layer.id])
  if (new Set(widgetIds).size !== widgetIds.length) fail('Layer IDs would collide in the editor')
  if (ordered[0].role !== 'background' || ordered.slice(1).some(layer => layer.role === 'background') ||
      ordered.filter(layer => layer.role === 'subject').length > 1) {
    fail('Expected one lowest-z background and at most one subject')
  }
  const manifest: MaterialV2Manifest = { format: 'tinix-material', version: 2, page, layers: ordered }
  if (Object.hasOwn(fields, 'sourceSha256')) manifest.sourceSha256 = digest(fields.sourceSha256, 'source')
  if (Object.hasOwn(fields, 'lockedInputs')) {
    if (!Array.isArray(fields.lockedInputs)) {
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
        if (alpha && check.kind === 'mask' && (!alpha.some(value => value === 0) || !alpha.some(Boolean))) {
          throw new Error('Invalid aperture mask')
        }
        if (alpha && check.kind === 'ink' && !alpha.some(Boolean)) throw new Error('Typography is empty')
        if (alpha && check.kind === 'ordinary' && significantComponents(alpha, size.width, size.height) !== 1) {
          throw new Error('Ordinary material requires one connected alpha region')
        }
      }
      assets.set(path, blob)
    } catch (error) {
      fail(path + ': ' + (error as Error).message)
    }
  }
  return { manifest, assets }
}
