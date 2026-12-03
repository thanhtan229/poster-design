import { wGroupSetting } from '@/components/modules/widgets/wGroup/groupSetting'
import pageDefault from '@/store/design/canvas/page-default'
import { photoFrameLayer } from '@/utils/tinix/cut-piece-review'
import { openTemplateOnCanvas } from '@/utils/tinix/design-file'
import { readMaterialV2, type MaterialV2Box, type MaterialV2Layer } from './material-v2-contract'

type MaterialV2Package = Awaited<ReturnType<typeof readMaterialV2>>
type AssetUrl = (path: string) => string
type PublishAssets = (assets: ReadonlyMap<string, Blob>) => Promise<AssetUrl>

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
  if (!row.printRole) return {}
  return { printRole: row.printRole, ...(id && row.printRole === 'raised' ? { printGroup: id } : {}) }
}

export function buildMaterialV2Layout(pack: MaterialV2Package, assetUrl: AssetUrl) {
  const { page, layers } = pack.manifest
  const widgets = [...layers].sort((a, b) => a.z - b.z).flatMap(row => {
    const art = assetUrl(row.asset.path)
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
        templateBorderMm: row.borderMm ?? 0,
        subjectFrame: { left: anchor.x, top: anchor.y, width: anchor.width, height: anchor.height },
      }]
    }
    return [{ ...image(row.id, row.box, art), ...printUnit(row) }]
  })
  return {
    global: { ...pageDefault, width: page.width, height: page.height, dpi: page.dpi, record: {} },
    layers: widgets,
  }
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
  // Save/Reopen embeds the rendered assets. Authored originals remain in the source package.
  const displayAssets = new Map<string, Blob>()
  for (const row of pack.manifest.layers) {
    const refs = row.photo ? [row.asset, row.photo.asset, row.photo.mask] : [row.asset]
    for (const { path } of refs) {
      const blob = pack.assets.get(path)
      if (!blob) throw new Error(`Thiếu asset đã xác thực: ${path}`)
      displayAssets.set(path, blob)
    }
  }
  const layout = buildMaterialV2Layout(pack, await publishAssets(displayAssets))
  const opened = await openTemplateOnCanvas(layout, file.name.replace(/\.zip$/i, ''))
  return { opened, manifest: pack.manifest }
}
