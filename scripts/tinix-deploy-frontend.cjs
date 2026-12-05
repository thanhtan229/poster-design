// [TINIX] Build in isolation and publish the frontend index after all assets are available.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { randomUUID } = require('node:crypto')
const { parseArgs } = require('node:util')
const { createHash } = require('node:crypto')
const { writeAtomic } = require('./lib/write-atomic.cjs')

const root = path.resolve(__dirname, '..')
const hash = bytes => createHash('sha256').update(bytes).digest('hex')

function publishFrontend(source, dist) {
  const index = path.join(dist, 'index.html')
  const previous = fs.existsSync(index) ? fs.readFileSync(index) : null
  const original = fs.readFileSync(path.join(source, 'index.html'))
  const deployId = randomUUID()
  const next = Buffer.concat([original, Buffer.from(`\n<!-- TinixPoster deploy ${deployId} -->\n`)])
  const pending = []
  for (const entry of fs.readdirSync(source, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue
    assert(entry.isFile(), 'Unexpected build entry: ' + entry.name)
    const from = path.join(entry.parentPath, entry.name)
    const name = path.relative(source, from)
    if (name === 'index.html') continue
    const to = path.join(dist, name)
    if (fs.existsSync(to)) {
      assert(fs.readFileSync(to).equals(fs.readFileSync(from)), 'Existing frontend asset differs: ' + name)
    } else {
      pending.push({ from, to })
    }
  }
  for (const { from, to } of pending) {
    fs.mkdirSync(path.dirname(to), { recursive: true })
    fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL)
  }
  const current = fs.existsSync(index) ? fs.readFileSync(index) : null
  assert.deepEqual(current, previous, 'Frontend index changed while publishing')
  fs.mkdirSync(dist, { recursive: true })
  writeAtomic(index, next)
  return { deployId, buildSha256: hash(original), deployedSha256: hash(next), newAssets: pending.length }
}

function main() {
  const { values } = parseArgs({ options: { dist: { type: 'string', default: path.join(root, 'dist') } } })
  const runtime = path.join(root, '.runtime')
  fs.mkdirSync(runtime, { recursive: true })
  const staging = fs.mkdtempSync(path.join(runtime, 'frontend-deploy-'))
  try {
    const built = spawnSync(process.execPath, [
      path.join(root, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', staging,
    ], { cwd: root, stdio: 'inherit' })
    if (built.error) throw built.error
    if (built.status !== 0) throw new Error('Vite build failed (' + (built.signal || built.status) + ')')
    console.log('[Tinix deploy]', JSON.stringify(publishFrontend(staging, path.resolve(values.dist))))
  } finally {
    fs.rmSync(staging, { recursive: true, force: true })
  }
}

try { main() } catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
