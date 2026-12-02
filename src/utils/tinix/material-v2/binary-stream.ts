// [TINIX] Bound the output that native DEFLATE can allocate during a single input write.
async function* compressedBlocks(source: ReadableStream<Uint8Array<ArrayBuffer>>) {
  const bytesPerBlock = 8 * 1024
  const reader = source.getReader()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return
      for (let offset = 0; offset < value.byteLength; offset += bytesPerBlock) {
        yield value.subarray(offset, offset + bytesPerBlock)
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}

export function boundedDeflateInput(source: ReadableStream<Uint8Array<ArrayBuffer>>) {
  const blocks = compressedBlocks(source)
  return new ReadableStream<BufferSource>({
    async pull(controller) {
      const next = await blocks.next()
      if (next.done) controller.close()
      else controller.enqueue(next.value)
    },
    async cancel() { await blocks.return(undefined) },
  })
}
