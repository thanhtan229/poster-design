// [TINIX] Danh sách mẫu cắt dán dạng gọn (GET /api/tinix/collage-templates?lite=1).
// Vì sao: danh sách đầy đủ gửi dữ liệu mọi mẫu (ảnh nhúng base64) trong một chuỗi JSON. Ở 17 mẫu chuỗi đã ~525 triệu
// ký tự, sát giới hạn chuỗi của V8 (~537 triệu): thêm một mẫu ~21 MB thì server báo "Invalid string length" và trang
// chủ không tải được mẫu nào. Bản gọn chỉ gửi thông tin thẻ + `preview`: bố cục giữ nguyên nhưng ảnh nhúng lớn được thu
// nhỏ (đủ cho ảnh xem trước DOM ~200 px). Dữ liệu đầy đủ lấy theo từng mẫu (GET /:id) khi mở mẫu.
const sharp = require('sharp')

/** Ảnh nhúng ngắn hơn ngưỡng này giữ nguyên (icon, mask nhỏ). */
const MIN_SHRINK_CHARS = 24000
/** Cạnh dài tối đa (px) của ảnh trong bản xem trước, tính theo tỉ lệ trang: trang 2000 px → ảnh full trang còn 320 px. */
const PREVIEW_PAGE_PX = 320

type Cached = { key: string; preview: any }
const cache = new Map<number, Cached>()

async function shrinkDataUrl(url: string, scale: number): Promise<string> {
  const m = /^data:image\/[a-z+.-]+;base64,/i.exec(url)
  if (!m) return url
  try {
    const img = sharp(Buffer.from(url.slice(m[0].length), 'base64'), { failOn: 'none' })
    const meta = await img.metadata()
    const w = Math.max(8, Math.round((meta.width || 8) * scale))
    const h = Math.max(8, Math.round((meta.height || 8) * scale))
    if (w >= (meta.width || 0)) return url
    const out: Buffer = await img.resize(w, h, { fit: 'fill' }).webp({ quality: 80, alphaQuality: 80 }).toBuffer()
    return 'data:image/webp;base64,' + out.toString('base64')
  } catch (e) {
    return url // ảnh lỗi: giữ nguyên, không làm hỏng danh sách
  }
}

async function shrinkValue(v: any, scale: number): Promise<any> {
  if (typeof v === 'string') return v.length >= MIN_SHRINK_CHARS && v.startsWith('data:image/') ? shrinkDataUrl(v, scale) : v
  if (Array.isArray(v)) return Promise.all(v.map((x) => shrinkValue(x, scale)))
  if (v && typeof v === 'object') {
    const out: any = {}
    for (const k of Object.keys(v)) out[k] = await shrinkValue(v[k], scale)
    return out
  }
  return v
}

/** Bố cục xem trước của một mẫu, có bộ nhớ đệm theo (id, version, updated_at). */
export async function collagePreview(row: any, loadData: () => string): Promise<any> {
  const key = `${row.version}|${row.updated_at}`
  const hit = cache.get(row.id)
  if (hit && hit.key === key) return hit.preview
  const layout = JSON.parse(loadData()) // chỉ đọc dữ liệu đầy đủ khi chưa có trong bộ nhớ đệm
  const g = (layout && layout.global) || {}
  const page = Math.max(Number(g.width) || 1000, Number(g.height) || 1000)
  const scale = Math.min(1, PREVIEW_PAGE_PX / page)
  // global.record giữ hồ sơ duyệt (vd. ảnh duyệt PNG ~7 MB của A9): ảnh xem trước không cần, bỏ khỏi bản gọn
  const { record, ...pageOnly } = g
  const preview = { global: pageOnly, layers: await shrinkValue(layout.layers || [], scale) }
  cache.set(row.id, { key, preview })
  return preview
}

/** Bỏ bộ nhớ đệm của mẫu đã xóa. */
export function forgetCollagePreview(id: number): void {
  cache.delete(id)
}
