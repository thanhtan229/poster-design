// [TINIX] Decode a v2 material PNG by scanline with CRC and bounded inflation.
import { crc32End, crc32Start, crc32Update } from './binary-crc32'
import { boundedDeflateInput } from './binary-stream'

const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
const IHDR = 0x49484452
const IDAT = 0x49444154
const IEND = 0x49454e44
const PLTE = 0x504c5445
const animatedChunks = [0x6163544c, 0x6663544c, 0x66644154]
const MiB = 1024 ** 2

const archiveAtlasBudget = {
  scanlineBytes: MiB,
  filteredBytes: 1024 * MiB,
}

export async function materialPngHeader(file: Blob) {
  const bytes = new Uint8Array(await file.slice(0, 33).arrayBuffer())
  const header = new DataView(bytes.buffer)
  if (bytes.length !== 33 || signature.some((value, index) => bytes[index] !== value) ||
      header.getUint32(8) !== 13 || header.getUint32(12) !== IHDR ||
      crc32End(crc32Update(crc32Start, bytes.subarray(12, 29))) !== header.getUint32(29)) {
    throw new Error('Invalid material PNG header or CRC')
  }
  const width = header.getUint32(16)
  const height = header.getUint32(20)
  const depth = bytes[24]
  const color = bytes[25]
  const interlaced = bytes[28] === 1
  const validDepths: Record<number, number[]> = { 0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16] }
  if (!width || !height || width > 0x7fffffff || height > 0x7fffffff ||
      !validDepths[color]?.includes(depth) || bytes[26] || bytes[27] || bytes[28] > 1) {
    throw new Error('Invalid material PNG format')
  }
  return { width, height, depth, color, interlaced }
}

async function* validatedPngData(file: Blob) {
  let offset = 33
  let imageData = false
  let afterData = false
  let palette = false
  while (offset + 12 <= file.size) {
    const start = new Uint8Array(await file.slice(offset, offset + 8).arrayBuffer())
    const header = new DataView(start.buffer)
    const size = header.getUint32(0)
    const type = header.getUint32(4)
    if (size > 0x7fffffff || size > file.size - offset - 12 || type === IHDR ||
        start.subarray(4).some(byte => (byte < 65 || byte > 90) && (byte < 97 || byte > 122)) ||
        (start[6] & 32)) throw new Error('Invalid atlas PNG chunk')
    if (animatedChunks.includes(type)) throw new Error('Animated material PNGs are unsupported')
    if (!(start[4] & 32) && type !== IDAT && type !== IEND && type !== PLTE) {
      throw new Error('Unsupported critical material PNG chunk')
    }
    if (type === PLTE) {
      if (imageData || palette || !size || size > 768 || size % 3) throw new Error('Invalid material PNG palette')
      palette = true
    }
    if (type === IDAT) {
      if (afterData) throw new Error('Nonconsecutive material PNG data chunks')
      imageData = true
    } else if (imageData) afterData = true
    let crc = crc32Update(crc32Start, start.subarray(4))
    const reader = file.slice(offset + 8, offset + 8 + size).stream().getReader()
    try {
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        crc = crc32Update(crc, value)
        if (type === IDAT) yield value
      }
    } finally {
      await reader.cancel().catch(() => undefined)
      reader.releaseLock()
    }
    offset += size + 12
    const trailer = new DataView(await file.slice(offset - 4, offset).arrayBuffer())
    if (crc32End(crc) !== trailer.getUint32(0)) throw new Error('Material PNG chunk CRC mismatch')
    if (type === IEND) {
      if (!imageData || size !== 0 || offset !== file.size) throw new Error('Invalid material PNG end')
      return
    }
  }
  throw new Error('Missing material PNG end')
}

export async function requireStaticMaterialPng(file: Blob) {
  await materialPngHeader(file)
  for await (const bytes of validatedPngData(file)) {
    if (!bytes.byteLength) throw new Error('Invalid material PNG data')
  }
}

function paeth(a: number, b: number, c: number) {
  const base = a + b - c
  const da = Math.abs(base - a)
  const db = Math.abs(base - b)
  const dc = Math.abs(base - c)
  return da <= db && da <= dc ? a : db <= dc ? b : c
}

function restoreRow(filtered: Uint8Array, row: Uint8Array, previous: Uint8Array) {
  const filter = filtered[0]
  if (filter === 0) {
    row.set(filtered.subarray(1))
    return
  }
  if (filter > 4) throw new Error('Invalid material PNG row filter')
  for (let byte = 0; byte < row.length; byte++) {
    const left = byte >= 4 ? row[byte - 4] : 0
    const up = previous[byte]
    let delta = left
    if (filter === 2) delta = up
    if (filter === 3) delta = (left + up) >>> 1
    if (filter === 4) delta = paeth(left, up, byte >= 4 ? previous[byte - 4] : 0)
    row[byte] = filtered[byte + 1] + delta
  }
}

function atlasScanlineBytes(size: Awaited<ReturnType<typeof materialPngHeader>>) {
  if (size.color !== 6 || size.depth !== 8 || size.interlaced) {
    throw new Error('Atlas scanline path requires non-interlaced RGBA8 PNG')
  }
  const scanline = size.width * 4 + 1
  if (scanline > archiveAtlasBudget.scanlineBytes ||
      size.height > Math.floor(archiveAtlasBudget.filteredBytes / scanline)) {
    throw new Error('Material atlas exceeds scanline or inflate-work budget')
  }
  return scanline
}

export async function scanMaterialAtlas(file: Blob, size: Awaited<ReturnType<typeof materialPngHeader>>,
  onRow: (data: Uint8Array, row: number) => Promise<void> | void) {
  const scanline = atlasScanlineBytes(size)
  const compressed = validatedPngData(file)
  const stream = new ReadableStream<Uint8Array<ArrayBuffer>>({
    async pull(controller) {
      const next = await compressed.next()
      if (next.done) controller.close()
      else controller.enqueue(next.value)
    },
    async cancel() { await compressed.return(undefined) },
  })
  const reader = boundedDeflateInput(stream).pipeThrough(new DecompressionStream('deflate')).getReader()
  const filtered = new Uint8Array(scanline)
  let current = new Uint8Array(scanline - 1)
  let previous = new Uint8Array(scanline - 1)
  let filled = 0
  let y = 0
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      for (let offset = 0; offset < value.byteLength;) {
        if (y >= size.height) throw new Error('Material PNG inflated beyond its declared dimensions')
        const count = Math.min(value.byteLength - offset, scanline - filled)
        filtered.set(value.subarray(offset, offset + count), filled)
        filled += count
        offset += count
        if (filled !== scanline) continue
        restoreRow(filtered, current, previous)
        const pending = onRow(current, y++)
        if (pending) await pending
        filled = 0
        const swap = previous
        previous = current
        current = swap
      }
    }
    if (y !== size.height || filled) throw new Error('Truncated material PNG scanline data')
  } finally {
    await reader.cancel().catch(() => undefined)
    reader.releaseLock()
    await compressed.return(undefined)
  }
}
