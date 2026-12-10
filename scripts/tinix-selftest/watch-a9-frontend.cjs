// [TINIX] The pinned A9 backend stays intact. Its launcher owns the QA watcher.
const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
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

// [TINIX] One locked A9 import per launcher startup. Its outcome only affects the report.
async function reportA9Startup(buildSha256) {
  const release = path.resolve(path.dirname(index), '..')
  const configPath = path.join(release, '..', 'a9-gui-qa.json')
  const out = path.join(root, '.runtime', 'a9-gui-' + port + '-auto')
  fs.mkdirSync(out, { recursive: true })
  const run = fs.mkdtempSync(path.join(out, 'startup-'))
  const result = { app, buildSha256, mode: 'report-only', status: 'FAIL' }
  try {
    let config
    try { config = JSON.parse(fs.readFileSync(configPath, 'utf8')) }
    catch (error) {
      if (error.code !== 'ENOENT') throw error
      result.status = 'SKIP'
      result.reason = 'Chưa có a9-gui-qa.json cạnh thư mục release'
      return
    }
    const args = [path.join(root, 'scripts', 'tinix-a9-gui-check.mjs'), '--app', app,
      '--release', release, '--out', run, '--db', path.join(release, 'service', 'data', 'poster.db')]
    for (const key of ['archive', 'approved-draw', 'review-lock', 'baseline']) {
      assert(typeof config?.[key] === 'string' && config[key].trim(), 'A9 GUI config thiếu ' + key)
      args.push('--' + key, path.resolve(path.dirname(configPath), config[key]))
    }
    const exitCode = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, args, {
        cwd: root, stdio: 'inherit', windowsHide: true, signal: controller.signal,
      })
      child.once('error', reject)
      child.once('close', resolve)
    })
    const folder = fs.readdirSync(run).find(name => name.startsWith('a9-gui-'))
    if (folder) result.report = path.join(folder, 'production-qa.json')
    assert.equal(exitCode, 0, 'Bộ kiểm GUI A9 thoát với mã ' + exitCode)
    assert(folder, 'Thiếu báo cáo GUI A9')
    const report = JSON.parse(fs.readFileSync(path.join(run, result.report), 'utf8'))
    assert.equal(report.status, 'PASS')
    assert.equal(report.indexSha256, buildSha256, 'Frontend đã đổi trong lúc kiểm GUI A9')
    result.status = 'PASS'
  } catch (error) {
    result.reason = error.message
    if (controller.signal.aborted) result.status = 'ABORTED'
  } finally {
    const report = path.join(run, 'startup.json')
    fs.writeFileSync(report, JSON.stringify(result, null, 2) + '\n')
    console.log('[A9 GUI] ' + result.status + ': ' + report)
  }
}

async function waitForFrontend() {
  assert(index && /^\d+$/.test(port), 'Expected a pinned A9 index and port')
  const deadline = Date.now() + 20000
  while (Date.now() < deadline && !controller.signal.aborted) {
    try {
      const response = await fetch(app + '/home', {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(1000)]),
      })
      const served = createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex')
      const expected = createHash('sha256').update(fs.readFileSync(index)).digest('hex')
      if (response.ok && served === expected) return expected
    } catch (error) {
      if (controller.signal.aborted) return
    }
    await delay(300)
  }
  if (!controller.signal.aborted) throw new Error('Pinned frontend did not become ready at ' + app)
}

async function main() {
  const build = await waitForFrontend()
  if (!build) return
  // Run the two browser checks serially. A9 results never block the existing watcher.
  await reportA9Startup(build).catch(error => console.error('[A9 GUI] ' + error.message))
  if (controller.signal.aborted) return
  require('../../service/node_modules/ts-node').register({
    transpileOnly: true, project: path.join(root, 'service/tsconfig.json'),
  })
  const { watchFramePhotoBuild } = require('../../service/src/tinix/qa/frame-photo-build.ts')
  stop = watchFramePhotoBuild(index, [
    '--app', app,
    '--db', path.resolve(path.dirname(index), '../service/data/poster.db'),
    '--out', path.join(root, '.runtime', 'frame-photo-' + port + '-auto'),
  ])
  console.log('[A9 QA] Watching ' + app)
}

main().catch(error => {
  console.error('[A9 QA] ' + error.message)
  process.exitCode = 1
  if (process.connected) process.disconnect()
})
