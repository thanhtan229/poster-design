// [TINIX] The pinned A9 backend stays intact. Its launcher owns the QA watcher.
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const { setTimeout: delay } = require('node:timers/promises')

const [index, port] = process.argv.slice(2)
const app = 'http://127.0.0.1:' + port
const root = path.resolve(__dirname, '../..')
let stop
const controller = new AbortController()
process.once('disconnect', () => {
  controller.abort()
  if (stop) stop()
})

async function main() {
  assert(index && /^\d+$/.test(port), 'Expected a pinned A9 index and port')
  const deadline = Date.now() + 20000
  while (Date.now() < deadline && !controller.signal.aborted) {
    try {
      const response = await fetch(app + '/home', {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(1000)]),
      })
      const served = createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex')
      const expected = createHash('sha256').update(fs.readFileSync(index)).digest('hex')
      if (response.ok && served === expected) {
        require('../../service/node_modules/ts-node').register({
          transpileOnly: true, project: path.join(root, 'service/tsconfig.json'),
        })
        const { watchFramePhotoBuild } = require('../../service/src/tinix/qa/frame-photo-build.ts')
        // This QA entry point reads catalog data and only writes reports.
        stop = watchFramePhotoBuild(index, [
          '--app', app,
          '--db', path.resolve(path.dirname(index), '../service/data/poster.db'),
          '--out', path.join(root, '.runtime', 'frame-photo-' + port + '-auto'),
        ])
        console.log('[A9 QA] Watching ' + app)
        return
      }
    } catch (error) {
      if (controller.signal.aborted) return
    }
    await delay(300)
  }
  if (!controller.signal.aborted) throw new Error('Pinned frontend did not become ready at ' + app)
}

main().catch(error => {
  console.error('[A9 QA] ' + error.message)
  process.exitCode = 1
  if (process.connected) process.disconnect()
})
