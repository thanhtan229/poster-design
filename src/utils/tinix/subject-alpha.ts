import { cutoutCanvas } from './cutout-workspace'

export type SubjectPixels = { blob: Blob; w: number; h: number }

// [TINIX] Identify PNG by its bytes. A proxy or upload can supply the wrong MIME.
const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10]

async function pixels(blob: Blob) {
  const bmp = await createImageBitmap(blob)
  try {
    const { context } = cutoutCanvas(bmp.width, bmp.height)
    context.drawImage(bmp, 0, 0)
    return context.getImageData(0, 0, bmp.width, bmp.height)
  } finally {
    bmp.close()
  }
}

async function crop(image: ImageData, threshold: number, original?: Blob): Promise<SubjectPixels | null> {
  const { data, width, height } = image
  let left = width
  let top = height
  let right = -1
  let bottom = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] <= threshold) continue
      left = Math.min(left, x)
      top = Math.min(top, y)
      right = Math.max(right, x)
      bottom = Math.max(bottom, y)
    }
  }
  if (right < left) return null
  const w = right - left + 1
  const h = bottom - top + 1
  if (original && w === width && h === height) return { blob: original, w, h }
  const { canvas, context } = cutoutCanvas(w, h)
  context.putImageData(image, -left, -top, left, top, w, h)
  const blob = await new Promise<Blob | null>(resolve => { canvas.toBlob(resolve, 'image/png') })
  if (!blob) throw new Error('Subject PNG encoding failed')
  return { blob, w, h }
}

export async function prepareSubjectImage(
  source: Blob,
  segment: (file: File) => Promise<Blob>,
): Promise<SubjectPixels | null> {
  const header = new Uint8Array(await source.slice(0, pngSignature.length).arrayBuffer())
  if (pngSignature.every((byte, i) => header[i] === byte)) {
    const png = new File([source], 'subject.png', { type: 'image/png' })
    const decoded = await pixels(png)
    if (decoded.data.some((value, i) => i % 4 === 3 && value < 255)) {
      // Preserve even the faintest nonzero alpha and fully transparent interior pixels.
      return crop(decoded, 0, png)
    }
    return crop(await pixels(await segment(png)), 8)
  }
  const file = new File([source], 'subject.jpg', { type: 'image/jpeg' })
  return crop(await pixels(await segment(file)), 8)
}
