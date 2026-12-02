// [TINIX] Incremental CRC-32 for PNG chunks and archive entries.
const table = Uint32Array.from({ length: 256 }, (_, index) => {
  let crc = index
  for (let bit = 0; bit < 8; bit++) crc = (crc & 1) ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1
  return crc
})

export const crc32Start = 0xffffffff

export function crc32Update(crc: number, bytes: Uint8Array) {
  let value = crc
  for (let index = 0; index < bytes.length; index++) value = table[(value ^ bytes[index]) & 255] ^ (value >>> 8)
  return value
}

export function crc32End(crc: number) {
  return (crc ^ crc32Start) >>> 0
}
