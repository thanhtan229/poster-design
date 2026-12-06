// [TINIX] Khung tách nền (templateRole 'subject'): đưa ảnh vào khung → tự tách nền (model đang chọn, BiRefNet lỗi thì U²-Net),
// cắt sát người, đặt vừa khung và dựng viền theo thiết lập của ô. Hộp khung gốc giữ trong `subjectFrame`.
// Gọi từ: thả ảnh lên khung (designBoard), "Thay ảnh" (wImageStyle), Tự áp dụng mẫu (photo-place).
import { ElMessage } from 'element-plus'
import i18n from '@/languages'
import api from '@/api'
import { useCanvasStore, useHistoryStore, useWidgetStore } from '@/store'
import { flushHistory } from '@/common/hooks/history' // [TINIX]
import { historyPatches } from '@/utils/widgets/diffLayouts'
import { birefnetCutout, getCutoutEngine } from './cutout-engine'
import { cutoutImage } from '@/components/business/image-cutout/ImageCutout/helper/useCutout'
import { applyStickerBorder } from './sticker-apply'
import { imageStickerPreset, stickerPreset, type StickerPreset } from './sticker-style'
import { prepareSubjectImage } from './subject-alpha'
import { subjectPlaceholder } from './template-sanitize'

export type FrameBox = { left: number; top: number; width: number; height: number }

const t = (k: string, p?: any): string => i18n.global.t(k, p) as string

export function isSubjectFrame(w: any): boolean {
  return !!w && w.type === 'w-image' && w.templateRole === 'subject' && !w.linkedPhotoId
}

export function isPreparedSubjectSample(image: any, page: any): boolean {
  if (!isSubjectFrame(image)) return false
  // Legacy A9 catalog rows predate the explicit marker and embed prepared artwork.
  return image.subjectSample ?? (!image.stickerBorder &&
    String(image.imgUrl).startsWith('data:image/png;') && Boolean(page.record?.a9CatalogSource))
}

/** Hộp khung tách nền: hộp lúc còn là ảnh giữ chỗ, nhớ lại sau lần đổ ảnh đầu tiên. */
export function subjectFrameOf(w: any): FrameBox {
  const f = w.subjectFrame
  if (f && f.width > 0 && f.height > 0) return { left: f.left, top: f.top, width: f.width, height: f.height }
  return { left: Number(w.left) || 0, top: Number(w.top) || 0, width: Number(w.width) || 1, height: Number(w.height) || 1 }
}

const busy = new Set<string>()

// [TINIX] Only opaque source images reach the selected segmentation engine.
async function segmentSubject(file: File): Promise<Blob> {
  if (getCutoutEngine() === 'birefnet') {
    try {
      return await birefnetCutout(file)
    } catch (e: any) {
      ElMessage.warning(t('tinix.ui.cutoutEngine.birefnet_loi_dung_u2net', { msg: e?.message || '' }))
    }
  }
  const blob = await cutoutImage(file, () => undefined)
  if (!blob) throw new Error(t('tinix.ui.subjectFill.cut_failed'))
  return blob
}

const radians = (deg: any) => ((parseFloat(String(deg || 0)) || 0) * Math.PI) / 180

/** Hộp người trong khung: vừa khung trừ viền, chân chạm đáy khung, giữa ngang; xoay theo góc của lớp. */
function placeInFrame(frame: FrameBox, natW: number, natH: number, pad: number, rotate: any) {
  const availW = Math.max(10, frame.width - pad * 2)
  const availH = Math.max(10, frame.height - pad * 2)
  const k = Math.min(availW / natW, availH / natH)
  const width = natW * k
  const height = natH * k
  // độ lệch tâm (trong hệ toạ độ của khung) rồi xoay theo góc lớp quanh tâm khung
  const dx = 0
  const dy = frame.height / 2 - pad - height / 2
  const a = radians(rotate)
  const cx = frame.left + frame.width / 2 + (dx * Math.cos(a) - dy * Math.sin(a))
  const cy = frame.top + frame.height / 2 + (dx * Math.sin(a) + dy * Math.cos(a))
  return { left: cx - width / 2, top: cy - height / 2, width, height }
}

// [TINIX] Prepare the finished SUBJECT edit before committing it to an existing or new page.
export async function prepareSubjectEdit(w: any, photo: { url: string; hq?: string }, dpi: number) {
  const frame = subjectFrameOf(w)
  // [TINIX] Resolve the slot preset before discarding the previous PNG and its metadata.
  const preset = imageStickerPreset(w)
  const note = ElMessage({ type: 'info', message: t('tinix.ui.subjectFill.working'), duration: 0 })
  try {
    // [TINIX] Preserve transparent PNG alpha before applying the existing fit and sticker border.
    const response = await fetch(photo.hq || photo.url)
    if (!response.ok) throw new Error(t('tinix.ui.subjectFill.load_failed'))
    const trimmed = await prepareSubjectImage(await response.blob(), segmentSubject)
    if (!trimmed) throw new Error(t('tinix.ui.subjectFill.empty'))
    const uploaded: any = await api.material.upload({ file: new File([trimmed.blob], 'subject.png', { type: 'image/png' }) }, () => undefined)
    const url = uploaded && uploaded.url
    if (!url) throw new Error(t('tinix.ui.subjectFill.upload_failed'))
    // The original frame allowance anchors the feet. Editing the border can extend past that frame.
    const frameMm = stickerPreset(null, w.templateBorderMm ?? w.stickerBorder?.mm).mm
    const pad = frameMm > 0 ? (frameMm * dpi) / 25.4 + 4 : 0
    const edit = {
      ...(w.subjectBorder && { subjectBorder: preset }),
      ...placeInFrame(frame, trimmed.w, trimmed.h, pad, w.rotate),
      rotate: w.rotate, imgUrl: url, fit: 'fill', cropX: 50, cropY: 50, zoom: 1, subjectFrame: frame, subjectSample: false,
      origin: undefined, stickerBorder: undefined, cutInset: undefined, printInset: undefined,
      cutoutEdit: undefined, cutoutBorderUrl: undefined, cutoutRepair: undefined, recolor: undefined,
      imgRotate: 0, transform: '', cropEdit: undefined, isNinePatch: false,
    }
    if (preset.mm > 0) await applyStickerBorder(edit, preset, dpi)
    ElMessage.success(preset.mm > 0 ? t('tinix.ui.subjectFill.done_mm', { mm: preset.mm }) : t('tinix.ui.subjectFill.done'))
    return edit
  } catch (e: any) {
    ElMessage.error(t('tinix.ui.subjectFill.failed', { msg: e?.message || String(e) }))
    return null
  } finally {
    note.close()
  }
}

// Both raster operations prepare a detached edit. An undo, page switch or concurrent layer edit
// while the PNG is rendering invalidates the pending edit.
async function commitImageEdit(uuid: string, prepare: (image: any, dpi: number) => Promise<object | null>): Promise<boolean> {
  const store = useWidgetStore()
  const canvas = useCanvasStore()
  const find = () => (store.dWidgets as any[]).find(w => w.uuid === uuid)
  const w = find()
  if (!w || busy.has(uuid)) return false
  busy.add(uuid)
  try {
    const page = canvas.dPage
    const dpi = Number(page.dpi) || 300
    const beforeText = JSON.stringify(w)
    const edit = await prepare(JSON.parse(beforeText), dpi)
    if (!edit) return false
    if (canvas.dPage !== page || (Number(page.dpi) || 300) !== dpi || find() !== w || JSON.stringify(w) !== beforeText) {
      throw new Error(t('tinix.ui.stickerBorder.layer_changed'))
    }
    flushHistory()
    const path = [canvas.dCurrentPage, 'layers', store.dWidgets.indexOf(w)]
    Object.assign(w, edit)
    const active: any = store.dActiveElement
    if (active && active.uuid === uuid && active !== w) Object.assign(active, w)
    store.updateDWidgets()
    const after = JSON.parse(JSON.stringify(w))
    // Immer freezes the snapshots used for patch generation. Keep them separate from live layer data.
    const { patches, inversePatches } = historyPatches(JSON.parse(beforeText), after)
    if (patches.length) {
      const onPage = (patch: any) => ({ ...patch, path: [...path, ...patch.path] })
      useHistoryStore().changeHistory({ patches: patches.map(onPage), inversePatches: inversePatches.map(onPage) })
    }
    return true
  } finally {
    busy.delete(uuid)
  }
}

export async function fillSubjectFrame(uuid: string, photo: { url: string; hq?: string }): Promise<boolean> {
  if (!photo?.url) return false
  try {
    return await commitImageEdit(uuid, (image, dpi) => isSubjectFrame(image) ? prepareSubjectEdit(image, photo, dpi) : Promise.resolve(null))
  } catch (e: any) {
    ElMessage.error(t('tinix.ui.subjectFill.failed', { msg: e?.message || String(e) }))
    return false
  }
}

export function editImageBorder(uuid: string, value: StickerPreset): Promise<boolean> {
  return commitImageEdit(uuid, async (image, dpi) => {
    const preset = stickerPreset(value)
    const edit = { ...image }
    if (isSubjectFrame(image)) {
      edit.subjectBorder = preset
      edit.subjectFrame = subjectFrameOf(image)
      edit.templateBorderMm = image.templateBorderMm ?? image.stickerBorder?.mm ?? 0
      // The archive's prepared PNG can already contain paper pixels. Save the preset for the first clean replacement.
      if (isPreparedSubjectSample(image, useCanvasStore().dPage)) return edit
      if (image.fit === 'cover' && String(image.imgUrl).startsWith('data:image/svg+xml')) {
        edit.imgUrl = subjectPlaceholder(image, preset.mm)
        return edit
      }
    }
    await applyStickerBorder(edit, preset, dpi)
    return edit
  })
}
