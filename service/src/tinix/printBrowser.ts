import { cancelQueuedRender, queueRun } from '../utils/node-queue'

// [TINIX] One browser per export, with a fresh tab for each capture.
export function createPrintBrowser() {
  let pending: Promise<any> | undefined
  let closing = Promise.resolve()
  let controller = new AbortController()
  let idle: ReturnType<typeof setTimeout> | undefined
  let active = 0
  let disposed = false

  function close() {
    if (idle) clearTimeout(idle)
    controller.abort()
    controller = new AbortController()
    const browser = pending
    pending = undefined
    if (browser) closing = closing.then(() => browser.then(b => b.close()).catch(() => undefined))
    return closing
  }

  async function run(render: Function, url: string, options: any, sign: string) {
    if (disposed) throw new Error('Bộ xuất đã hủy.')
    if (idle) clearTimeout(idle)
    const signal = controller.signal
    const cancel = () => cancelQueuedRender(sign)
    signal.addEventListener('abort', cancel, { once: true })
    active++
    try {
      return await queueRun(render, url, {
        ...options, signal,
        openBrowser: async (launch: () => Promise<any>) => {
          await closing
          signal.throwIfAborted()
          if (!pending) pending = launch()
          return pending
        },
      }, sign)
    } finally {
      active--
      signal.removeEventListener('abort', cancel)
      if (active === 0 && pending) {
        idle = setTimeout(() => { void close() }, 15_000)
        idle.unref()
      }
    }
  }

  return {
    run, close,
    dispose() {
      disposed = true
      return close()
    },
  }
}
