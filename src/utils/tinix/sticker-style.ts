// [TINIX] Per-slot settings are independent of the PNG currently displayed.
export type StickerStyle = 'none' | 'solid' | 'cotton'
export type StickerPaint = { style: Exclude<StickerStyle, 'none'>; color: string }
export type StickerPreset = { style: StickerStyle; mm: number; color: string }

export const DEFAULT_STICKER_COLOR = { none: '#ffffff', solid: '#ffffff', cotton: '#f2e7d0' }
export const MAX_STICKER_MM = 15 // Material v2 already accepts up to 15 mm.

export function stickerPreset(value?: Partial<StickerPreset> | null, fallbackMm = 0): StickerPreset {
  const raw = Number(value?.mm ?? fallbackMm)
  const mm = Number.isFinite(raw) ? Math.max(0, Math.min(MAX_STICKER_MM, raw)) : 0
  const style = mm === 0 || value?.style === 'none' ? 'none' : value?.style === 'cotton' ? 'cotton' : 'solid'
  const color = typeof value?.color === 'string' && /^#[0-9a-f]{6}$/i.test(value.color)
    ? value.color.toLowerCase()
    : DEFAULT_STICKER_COLOR[style]
  return { style, mm: style === 'none' ? 0 : mm, color }
}

export function imageStickerPreset(image: any): StickerPreset {
  if (image.templateRole === 'subject') {
    if (image.subjectBorder) return stickerPreset(image.subjectBorder, image.templateBorderMm ?? image.stickerBorder?.mm)
    if (image.templateBorderMm !== undefined) return stickerPreset(null, image.templateBorderMm)
  }
  return stickerPreset(image.stickerBorder)
}
