import { wGroupSetting } from '@/components/modules/widgets/wGroup/groupSetting'
import pageDefault from '@/store/design/canvas/page-default'
import { photoFrameLayer } from '@/utils/tinix/cut-piece-review'
import { openTemplateOnCanvas } from '@/utils/tinix/design-file'
import { getFonts } from '@/api/material'
import { wTextSetting } from '@/components/modules/widgets/wText/wTextSetting'
import { readFontProfile } from '../../../shared/font-profile'
import { readMaterialV2, type MaterialV2Box, type MaterialV2Layer } from './material-v2-contract'

type MaterialV2Package = Awaited<ReturnType<typeof readMaterialV2>>
type AssetUrl = (path: string) => string
type PublishAssets = (assets: ReadonlyMap<string, Blob>) => Promise<AssetUrl>
type VerifiedFont = { id: number; alias: string; value: string; url: string; technical?: string }

function image(id: string, box: MaterialV2Box, src: string, parent = '-1') {
  return { ...photoFrameLayer(box, id, src, parent), uuid: id, fit: 'fill' }
}

function group(id: string, row: MaterialV2Layer) {
  const { x, y, width, height } = row.box
  return {
    ...wGroupSetting,
    name: row.id,
    uuid: id,
    left: x,
    top: y,
    width,
    height,
    record: { ...wGroupSetting.record, width, height },
  }
}

function printUnit(row: MaterialV2Layer, id?: string) {
  const printGroup = row.printGroup ?? (row.printRole === 'raised' ? id : undefined)
  return {
    ...(row.printRole ? { printRole: row.printRole } : {}),
    ...(printGroup ? { printGroup } : {}),
    ...(row.cutOuterOnly !== undefined ? { cutOuterOnly: row.cutOuterOnly } : {}),
    ...(row.subjectSampleOf ? { subjectSampleOf: row.subjectSampleOf } : {}), // [TINIX]
  }
}

export function buildMaterialV2Layout(pack: MaterialV2Package, assetUrl: AssetUrl, fonts = new Map<string, VerifiedFont>()) {
  const { page, layers } = pack.manifest
  const widgets = [...layers].sort((a, b) => a.z - b.z).flatMap<Record<string, unknown>>(row => {
    // [TINIX] A live text declaration replaces its image-ink group on import.
    if (row.liveText) {
      const { family, fontSha256, rotate, fontWeight, ...text } = row.liveText
      const fontClass = fonts.get(fontSha256)
      if (!fontClass || fontClass.value !== family) throw new Error('Chưa xác minh được font: ' + family)
      return [{
        ...wTextSetting, ...text, ...printUnit(row), uuid: row.id, name: row.id, parent: '-1', type: 'w-text',
        rotate: rotate + 'deg', fontClass, fontFamily: family,
        fontWeight: String(fontWeight), text: text.text.replaceAll('&', '&amp;'),
        record: { width: text.width, height: text.height, minWidth: text.fontSize, minHeight: text.fontSize, dir: 'horizontal' },
      }]
    }
    const art = assetUrl(row.asset.path)
    // [TINIX] The backing remains a separate material. Only the mounted image is a slot.
    if (row.role === 'mounted-photo') return [{
      ...image(row.id, row.box, art),
      ...printUnit(row),
      ...(row.photoMask ? { mask: assetUrl(row.photoMask.path) } : {}),
      fit: 'cover',
      slot: true,
      templateRole: 'photo',
    }]
    if (row.role === 'frame') {
      const { photo } = row
      if (!photo) throw new Error(`Ảnh và aperture bắt buộc cho ${row.id}.`)
      const print = printUnit(row, row.id)
      return [
        { ...group(row.id, row), ...print },
        {
          ...image(`${row.id}-photo`, photo.box, assetUrl(photo.asset.path), row.id),
          fit: 'cover',
          mask: assetUrl(photo.mask.path),
          slot: true,
          templateRole: 'photo',
          ...print,
        },
        { ...image(`${row.id}-rim`, row.box, art, row.id), ...print },
      ]
    }
    if (row.role === 'typography') {
      const { ink } = row
      if (!ink) throw new Error(`Thiếu nguồn mực cho ${row.id}.`)
      const print = printUnit({ ...row, printRole: row.printRole ?? 'base' }, ink.id)
      return [
        {
          ...group(ink.id, row),
          ...print,
          materialInkSource: { id: row.id, sha256: ink.source.sha256, lockedTarget: ink.target },
        },
        { ...image(`${ink.id}-ink`, row.box, art, ink.id), ...print },
      ]
    }
    if (row.role === 'subject') {
      const anchor = row.replacementBox
      if (!anchor) throw new Error('Thiếu vùng đặt ảnh thay cho SUBJECT.')
      return [{
        ...image(row.id, row.box, art),
        ...printUnit(row),
        slot: true,
        templateRole: 'subject',
        subjectSample: true, // [TINIX] The archive already supplies the prepared subject artwork.
        templateBorderMm: row.subjectBorder?.mm ?? row.borderMm ?? 0,
        ...(row.subjectBorder ? { subjectBorder: row.subjectBorder } : {}), // [TINIX]
        subjectFrame: { left: anchor.x, top: anchor.y, width: anchor.width, height: anchor.height },
      }]
    }
    return [{ ...image(row.id, row.box, art), ...printUnit(row),
      ...(row.previewOnly ? { printPreviewOnly: true } : {}) }]
  })
  // [TINIX] Enable the regular collage print dialog for the mounted/preview-only profile.
  const enablesPrintBundle = layers.some(row => row.role === 'mounted-photo' || row.previewOnly || row.printGroup || row.cutOuterOnly !== undefined)
  return {
    global: {
      ...pageDefault, width: page.width, height: page.height, dpi: page.dpi, record: {},
      materialArchiveCollage: true, ...(enablesPrintBundle ? { collage: true } : {}), // [TINIX] Keep legacy v2 archive behavior.
    },
    layers: widgets,
  }
}

async function verifyLiveFonts(pack: MaterialV2Package) {
  const specs = pack.manifest.layers.flatMap(row => row.liveText ? [row.liveText] : [])
  const fonts = new Map<string, VerifiedFont>()
  if (!specs.length) return fonts
  const catalog = await getFonts()
  for (const { family, fontSha256 } of specs) {
    if (fonts.get(fontSha256)?.value === family) continue
    const row = catalog.list.find(font => font.value === family)
    const url = readFontProfile(row?.technical)?.local_url || row?.woff
    if (!row || !url || !/^\/static\/fonts\/[\w.-]+\.(?:ttf|otf|woff2?)$/i.test(url)) {
      throw new Error('Material v2: Missing library font: ' + family)
    }
    const response = await fetch(url, { redirect: 'error' })
    if (!response.ok) throw new Error('Material v2: Cannot load library font: ' + family)
    const bytes = await response.arrayBuffer()
    const actual = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
      byte => byte.toString(16).padStart(2, '0')).join('')
    if (actual !== fontSha256) throw new Error('Material v2: Font SHA-256 mismatch: ' + family)
    fonts.set(fontSha256, { id: row.id, alias: row.alias, value: row.value, url, technical: row.technical })
  }
  return fonts
}

function asPngUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('Không thể mở dữ liệu PNG của vật liệu v2.'))
    }
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob.slice(0, blob.size, 'image/png'))
  })
}

async function embeddedAssets(assets: ReadonlyMap<string, Blob>): Promise<AssetUrl> {
  const urls = new Map<string, string>()
  for (const [path, blob] of assets) urls.set(path, await asPngUrl(blob))
  return path => {
    const url = urls.get(path)
    if (!url) throw new Error(`Thiếu asset đã xác thực: ${path}`)
    return url
  }
}

export async function importMaterialV2(file: File, publishAssets: PublishAssets = embeddedAssets) {
  const pack = await readMaterialV2(file)
  const fonts = await verifyLiveFonts(pack)
  // Save/Reopen embeds the rendered assets. Authored originals remain in the source package.
  const displayAssets = new Map<string, Blob>()
  for (const row of pack.manifest.layers) {
    const refs = row.photo ? [row.asset, row.photo.asset, row.photo.mask] :
      row.photoMask ? [row.asset, row.photoMask] : [row.asset]
    for (const { path } of refs) {
      const blob = pack.assets.get(path)
      if (!blob) throw new Error(`Thiếu asset đã xác thực: ${path}`)
      displayAssets.set(path, blob)
    }
  }
  const layout = buildMaterialV2Layout(pack, await publishAssets(displayAssets), fonts)
  const opened = await openTemplateOnCanvas(layout, file.name.replace(/\.zip$/i, ''))
  return { opened, manifest: pack.manifest }
}
