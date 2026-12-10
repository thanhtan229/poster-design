import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { createServer } from 'node:net'
import path from 'node:path'
import { performance } from 'node:perf_hooks'
import { setTimeout as delay } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { classifyReleaseRequest } from './tinix-release-requests.mjs'
import { checkCatalogLifecycle } from './lib/catalog-lifecycle-preflight.mjs' // [TINIX]

const sha = bytes => createHash('sha256').update(bytes).digest('hex')

function validateNode(expectedNode) {
  assert(expectedNode && path.isAbsolute(expectedNode), 'An absolute --node path is required')
  const executable = realpathSync(expectedNode)
  assert.equal(realpathSync(process.execPath), executable, 'Preflight is running under a different Node executable')
  const probe = spawnSync(executable, ['-p', 'JSON.stringify([process.execPath,process.version])'], {
    encoding: 'utf8', windowsHide: true, timeout: 5000, env: {},
  })
  if (probe.error) throw probe.error
  assert.equal(probe.status, 0, 'Cannot launch the selected Node executable')
  const [reportedPath, version] = JSON.parse(probe.stdout)
  assert.equal(realpathSync(reportedPath), executable, 'Spawned Node reports a different executable')
  assert.equal(version, process.version)
  assert.equal(typeof process.loadEnvFile, 'function', 'Node must support loading service/.env')
  return { executable, version }
}

function snapshot(root) {
  return Object.fromEntries(['data', 'static'].flatMap(directory => {
    const base = path.join(root, directory)
    return readdirSync(base, { recursive: true, withFileTypes: true })
      .filter(entry => !entry.isDirectory())
      .sort((left, right) => path.join(left.parentPath, left.name).localeCompare(path.join(right.parentPath, right.name)))
      .map(entry => {
        assert(entry.isFile(), 'Unexpected non-file in isolated state')
        const file = path.join(entry.parentPath, entry.name)
        return [path.relative(root, file), sha(readFileSync(file))]
      })
  }))
}

async function warmup(origin) {
  const url = origin + '/api/tinix/trim-renderer/warmup'
  assert.equal(classifyReleaseRequest(origin, { method: 'POST', url }), 'warmup')
  for (const request of [
    { method: 'POST', url: origin + '/design/save' },
    { method: 'POST', url: origin + '/api/tinix/collage-templates' },
    { method: 'POST', url, hasBody: true },
    { method: 'POST', url: url + '?unexpected=1' },
    { method: 'POST', url: url.replace(origin, 'http://127.0.0.1:7001') },
  ]) {
    assert(['write', 'outside'].includes(classifyReleaseRequest(origin, request)), 'Unsafe request reached the warmup allowlist')
  }
  const startedAt = performance.now()
  const response = await fetch(url, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(25000) })
  assert.equal(response.status, 204, 'Isolated renderer did not accept the warmup')
  assert.equal((await response.arrayBuffer()).byteLength, 0, 'Warmup returned an unexpected body')
  return { status: response.status, durationMs: Math.round(performance.now() - startedAt) }
}

async function preflight({ release, node, port, 'index-sha256': indexSha256, 'material-v2-review-root': fixture,
  'catalog-db-path': catalogDbPath }) {
  const selected = validateNode(node)
  assert(release && path.isAbsolute(release), 'An absolute --release path is required')
  assert(/^[0-9a-f]{64}$/.test(indexSha256 ?? ''), 'An approved --index-sha256 is required')
  const portNumber = Number(port)
  assert(Number.isInteger(portNumber) && portNumber >= 1024 && portNumber <= 65535 && portNumber !== 7001,
    'Choose an isolated port other than production 7001')
  const origin = 'http://127.0.0.1:' + portNumber
  assert(!fixture || path.isAbsolute(fixture), 'Use an absolute Material v2 review root')
  assert(!catalogDbPath || path.isAbsolute(catalogDbPath), 'Use an absolute catalog snapshot path')
  const dist = path.join(release, 'dist')
  const indexBytes = readFileSync(path.join(dist, 'index.html'))
  assert.equal(sha(indexBytes), indexSha256, 'Staged index differs from the approved build')
  const service = path.join(release, 'service')
  const tsNode = path.join(service, 'node_modules/ts-node/register/transpile-only.js')
  const server = path.join(service, 'src/main.ts')
  assert(existsSync(tsNode) && existsSync(server), 'Staged backend or its dependencies are missing')

  // [TINIX] Probe a fresh port before running browser checks against the disposable backend.
  await new Promise((resolve, reject) => {
    const probe = createServer()
    probe.once('error', reject)
    probe.listen(portNumber, '127.0.0.1', () => probe.close(resolve))
  })
  // The release contributes code and build bytes. Every writable service path starts empty.
  const tempRoot = realpathSync(tmpdir())
  const scratch = mkdtempSync(path.join(tempRoot, 'tinix-release-preflight-'))
  const cwd = path.join(scratch, 'service')
  let child
  try {
    for (const folder of ['data', 'static']) mkdirSync(path.join(cwd, folder), { recursive: true })
    // [TINIX] The lifecycle check loads the editor and its assets.
    cpSync(dist, path.join(scratch, 'dist'), { recursive: true, dereference: true })
    const env = {
      PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, USERPROFILE: process.env.USERPROFILE,
      TEMP: process.env.TEMP, LOCALAPPDATA: process.env.LOCALAPPDATA,
      NODE_ENV: 'development', PORT: String(portNumber), TINIX_DRAW_URL: origin + '/draw',
      TS_NODE_PROJECT: path.join(service, 'tsconfig.json'),
    }
    const backendStartedAt = performance.now()
    child = spawn(selected.executable, ['--require', tsNode, server, '--serve-dist'], {
      cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    })
    let output = ''
    let backendStartupMs
    let failure
    child.on('error', error => { failure = error })
    child.stdout.setEncoding('utf8').on('data', data => {
      output = (output + data).slice(-8000)
      if (backendStartupMs === undefined && output.includes('Screenshot Server start on ' + origin)) {
        backendStartupMs = Math.round(performance.now() - backendStartedAt)
      }
    })
    child.stderr.setEncoding('utf8').on('data', data => { output = (output + data).slice(-8000) })
    for (let attempt = 0; backendStartupMs === undefined && !failure && child.exitCode === null && attempt < 120; attempt++) await delay(250)
    if (failure) throw failure
    assert(backendStartupMs !== undefined && child.exitCode === null, 'Isolated backend did not start: ' + output)
    const index = await fetch(origin + '/home', { redirect: 'error', signal: AbortSignal.timeout(5000) })
    assert.equal(index.status, 200)
    assert.equal(sha(Buffer.from(await index.arrayBuffer())), indexSha256, 'Isolated backend served a different build')
    const before = snapshot(cwd)
    assert(Object.keys(before).some(file => file === path.join('data', 'poster.db')), 'Isolated database did not initialize')
    const rendererWarmup = await warmup(origin)
    assert.deepEqual(snapshot(cwd), before, 'Warmup changed persistent files in the isolated runtime')
    const catalogLifecycle = await checkCatalogLifecycle({ node: selected.executable, release, cwd, origin, source: catalogDbPath, env })
    const materialV2Typography = fixture
      ? await (await import('./lib/material-v2-font-preflight.mjs')).checkMaterialV2Fonts({ fixture, origin, service, cwd, dist })
      : undefined
    return {
      status: materialV2Typography?.status ?? 'PASS', node: selected, origin, indexSha256,
      warmupStatus: rendererWarmup.status, timingsMs: { backendStartup: backendStartupMs, rendererWarmup: rendererWarmup.durationMs },
      persistentFilesUnchanged: true, forbiddenRequestsExcluded: 5,
      catalogLifecycle, materialV2Typography,
    }
  } finally {
    if (child?.pid && child.exitCode === null) {
      if (process.platform === 'win32') {
        spawnSync('taskkill.exe', ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true, timeout: 5000 })
      } else child.kill()
    }
    for (let attempt = 0; child?.pid && child.exitCode === null && child.signalCode === null && attempt < 25; attempt++) {
      await delay(100)
    }
    assert(!child?.pid || child.exitCode !== null || child.signalCode !== null, 'Could not stop the isolated backend')
    const resolvedScratch = realpathSync(scratch)
    assert(path.dirname(resolvedScratch) === tempRoot && path.basename(resolvedScratch).startsWith('tinix-release-preflight-'),
      'Unexpected cleanup path for release preflight')
    rmSync(resolvedScratch, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 })
  }
}

try {
  const { values } = parseArgs({ options: {
    release: { type: 'string' }, node: { type: 'string' }, port: { type: 'string' }, 'index-sha256': { type: 'string' },
    'material-v2-review-root': { type: 'string' }, 'catalog-db-path': { type: 'string' },
  } })
  const report = await preflight(values)
  console.log(JSON.stringify(report))
  if (report.status !== 'PASS') process.exitCode = 1
} catch (error) {
  console.error('Release preflight: ' + error.message)
  process.exitCode = 1
}
