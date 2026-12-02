// [TINIX] Read ZIP entries with bounded streams and verify size and CRC.
import { crc32End, crc32Start, crc32Update } from './binary-crc32'
import { boundedDeflateInput } from './binary-stream'

export type ZipEntry = { name: string; size: number; blob: (limit?: number) => Promise<Blob> }
type ZipReadBudget = { entries: number; directoryBytes: number; expandedBytes: number }

type CentralEntry = {
  name: string; nameBytes: Uint8Array; flags: number; method: number
  size: number; compressed: number; crc: number; offset: number
}

async function zipBytes(file: Blob, start: number, length: number) {
  return new Uint8Array(await file.slice(start, start + length).arrayBuffer())
}

function findDirectory(bytes: Uint8Array, absoluteStart: number) {
  const view = new DataView(bytes.buffer)
  for (let position = bytes.length - 22; position >= 0; position--) {
    if (view.getUint32(position, true) !== 0x06054b50 ||
        position + 22 + view.getUint16(position + 20, true) !== bytes.length) continue
    const count = view.getUint16(position + 10, true)
    const length = view.getUint32(position + 12, true)
    const offset = view.getUint32(position + 16, true)
    if (view.getUint16(position + 4, true) || view.getUint16(position + 6, true) ||
        view.getUint16(position + 8, true) !== count || count === 65535 ||
        offset + length !== absoluteStart + position) throw new Error('Unsupported or invalid ZIP directory')
    return { count, length, offset }
  }
  throw new Error('Không phải tệp ZIP hợp lệ')
}

function readCentralDirectory(bytes: Uint8Array, count: number, budget?: ZipReadBudget) {
  const view = new DataView(bytes.buffer)
  const decoder = new TextDecoder('utf-8', { fatal: Boolean(budget) })
  const names = new Set<string>()
  const entries: CentralEntry[] = []
  let pointer = 0
  let expanded = 0
  for (let index = 0; index < count; index++) {
    if (pointer + 46 > bytes.length || view.getUint32(pointer, true) !== 0x02014b50) throw new Error('ZIP bị hỏng (danh mục)')
    const flags = view.getUint16(pointer + 8, true)
    const method = view.getUint16(pointer + 10, true)
    const crc = view.getUint32(pointer + 16, true)
    const compressed = view.getUint32(pointer + 20, true)
    const size = view.getUint32(pointer + 24, true)
    const nameLength = view.getUint16(pointer + 28, true)
    const offset = view.getUint32(pointer + 42, true)
    const next = pointer + 46 + nameLength + view.getUint16(pointer + 30, true) + view.getUint16(pointer + 32, true)
    if (!nameLength || next > bytes.length || view.getUint16(pointer + 34, true) ||
        [offset, size, compressed].includes(0xffffffff) || (flags & ~0x080e) || (method !== 0 && method !== 8)) {
      throw new Error('Unsupported or invalid ZIP entry')
    }
    const nameBytes = bytes.subarray(pointer + 46, pointer + 46 + nameLength)
    const name = decoder.decode(nameBytes)
    if (names.has(name) || name.includes('\0') ||
        (budget && (!/^[A-Za-z0-9_.-]+$/.test(name) || name === '.' || name === '..'))) throw new Error('Invalid ZIP entry name')
    names.add(name)
    expanded += size
    if (budget && expanded > budget.expandedBytes) throw new Error('ZIP expanded archive exceeds ingestion budget')
    entries.push({ name, nameBytes, flags, method, size, compressed, crc, offset })
    pointer = next
  }
  if (pointer !== bytes.length) throw new Error('ZIP directory has extra data')
  return entries
}

async function zipPayload(file: Blob, entry: CentralEntry, nextOffset: number) {
  const { offset, flags, method, crc, compressed, size, nameBytes } = entry
  if (offset + 30 > nextOffset) throw new Error('Invalid or overlapping ZIP entry')
  const bytes = await zipBytes(file, offset, 30)
  const local = new DataView(bytes.buffer)
  const descriptor = Boolean(flags & 8)
  const nameLength = local.getUint16(26, true)
  const start = offset + 30 + nameLength + local.getUint16(28, true)
  const end = start + compressed
  if (local.getUint32(0, true) !== 0x04034b50 || local.getUint16(6, true) !== flags ||
      local.getUint16(8, true) !== method || nameLength !== nameBytes.length || end > nextOffset ||
      (!descriptor && (local.getUint32(14, true) !== crc || local.getUint32(18, true) !== compressed || local.getUint32(22, true) !== size)) ||
      (method === 0 && compressed !== size)) throw new Error('Invalid ZIP local entry')
  const localName = await zipBytes(file, offset + 30, nameLength)
  if (localName.some((byte, index) => byte !== nameBytes[index])) throw new Error('ZIP entry names do not match')
  if (descriptor) {
    const record = await zipBytes(file, end, Math.min(16, nextOffset - end))
    const view = new DataView(record.buffer)
    const valid = (start: number) => start + 12 <= record.length && view.getUint32(start, true) === crc &&
      view.getUint32(start + 4, true) === compressed && view.getUint32(start + 8, true) === size
    if (!valid(0) && !(record.length === 16 && view.getUint32(0, true) === 0x08074b50 && valid(4))) {
      throw new Error('Invalid ZIP data descriptor')
    }
  }
  return file.slice(start, end)
}

async function verifyZipPayload(payload: Blob, entry: CentralEntry, limit?: number) {
  if (limit !== undefined && entry.size > limit) throw new Error('ZIP entry exceeds its resource budget')
  const stored = entry.method === 0
  const input = payload.stream()
  const stream = stored ? input : boundedDeflateInput(input).pipeThrough(new DecompressionStream('deflate-raw'))
  const reader = stream.getReader()
  const parts: BlobPart[] = []
  let bytes = 0
  let crc = crc32Start
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > entry.size) throw new Error('ZIP entry inflates beyond its declared size')
      crc = crc32Update(crc, value)
      if (!stored) parts.push(value)
    }
    if (bytes !== entry.size || crc32End(crc) !== entry.crc) throw new Error('ZIP entry size or CRC mismatch')
    return stored ? payload : new Blob(parts)
  } finally {
    await reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}

export async function unzip(file: Blob, budget?: ZipReadBudget): Promise<ZipEntry[]> {
  const tail = Math.max(0, file.size - 65557)
  const directory = findDirectory(await zipBytes(file, tail, file.size - tail), tail)
  if (budget && (directory.count > budget.entries || directory.length > budget.directoryBytes)) {
    throw new Error('ZIP metadata exceeds ingestion budget')
  }
  const entries = readCentralDirectory(await zipBytes(file, directory.offset, directory.length), directory.count, budget)
  const ordered = [...entries].sort((a, b) => a.offset - b.offset)
  const boundaries = new Map(ordered.map((entry, index) => [entry, ordered[index + 1]?.offset ?? directory.offset]))
  const payloads = await Promise.all(entries.map(entry => zipPayload(file, entry, boundaries.get(entry)!)))
  return entries.flatMap((entry, index) => entry.name.endsWith('/') ? [] : [{
    name: entry.name, size: entry.size, blob: (limit?: number) => verifyZipPayload(payloads[index], entry, limit),
  }])
}
