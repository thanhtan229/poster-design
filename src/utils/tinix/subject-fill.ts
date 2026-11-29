// [TINIX] Khung tách nền (templateRole 'subject'): đưa ảnh vào khung → tự tách nền (model đang chọn, BiRefNet lỗi thì U²-Net),
// cắt sát người, đặt vừa khung (chân chạm đáy khung, giữa theo chiều ngang, tính cả góc xoay) rồi thêm viền trắng
// đúng templateBorderMm (sticker-apply.ts). Hộp khung gốc nhớ ở `subjectFrame` để lần thay ảnh sau vẫn đặt đúng chỗ.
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
import { prepareSubjectImage } from './subject-alpha'

export type FrameBox = { left: number; top: number; width: number; height: number }

const t = (k: string, p?: any): string => i18n.global.t(k, p) as string

export function isSubjectFrame(w: any): boolean {
  return !!w && w.type === 'w-image' && w.templateRole === 'subject' && !w.linkedPhotoId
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
  const mm = Number(w.templateBorderMm) > 0 ? Number(w.templateBorderMm) : 0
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
    const pad = mm > 0 ? (mm * dpi) / 25.4 + 4 : 0 // viền + đệm trong suốt của ảnh có viền
    const edit = {
      ...placeInFrame(frame, trimmed.w, trimmed.h, pad, w.rotate),
      rotate: w.rotate, imgUrl: url, fit: 'fill', cropX: 50, cropY: 50, zoom: 1, subjectFrame: frame,
      origin: undefined, stickerBorder: undefined, cutInset: undefined, printInset: undefined,
      cutoutEdit: undefined, cutoutBorderUrl: undefined,
    }
    if (mm > 0) await applyStickerBorder(edit, mm, dpi)
    ElMessage.success(mm > 0 ? t('tinix.ui.subjectFill.done_mm', { mm }) : t('tinix.ui.subjectFill.done'))
    return edit
  } catch (e: any) {
    ElMessage.error(t('tinix.ui.subjectFill.failed', { msg: e?.message || String(e) }))
    return null
  } finally {
    note.close()
  }
}

/** Thay SUBJECT hiện tại trong một lần hoàn tác, kể cả khi xử lý ảnh lâu. */
export async function fillSubjectFrame(uuid: string, photo: { url: string; hq?: string }): Promise<boolean> {
  const store = useWidgetStore()
  const find = () => (store.dWidgets as any[]).find(w => w.uuid === uuid)
  const first = find()
  if (!isSubjectFrame(first) || busy.has(uuid) || !photo?.url) return false
  busy.add(uuid)
  try {
    const canvas = useCanvasStore()
    const edit = await prepareSubjectEdit(first, photo, Number(canvas.dPage.dpi) || 300)
    const w = find()
    if (!edit || w !== first) return false
    flushHistory()
    const path = [canvas.dCurrentPage, 'layers', store.dWidgets.indexOf(w)]
    const before = JSON.parse(JSON.stringify(w))
    Object.assign(w, edit)
    const active: any = store.dActiveElement
    if (active && active.uuid === uuid && active !== w) Object.assign(active, w)
    store.updateDWidgets()
    const after = JSON.parse(JSON.stringify(w))
    const { patches, inversePatches } = historyPatches(before, after)
    if (patches.length) {
      const onPage = (patch: any) => ({ ...patch, path: [...path, ...patch.path] })
      useHistoryStore().changeHistory({ patches: patches.map(onPage), inversePatches: inversePatches.map(onPage) })
    }
    return true
  } finally {
    busy.delete(uuid)
  }
}
