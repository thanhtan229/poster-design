// [TINIX] Exercise the staged importer with the exact production font profiles used by Bản 05.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readFile, utimes, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const production = 'http://127.0.0.1:7001'
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const importerPath = /^\/assets\/material-v2-editor-[A-Za-z0-9_-]+\.js$/
const fonts = {
  Allura: '9c142b2e515832c0dfc4ff8b8ea18f40314943bf937b72e2b23c4661bac14cc6',
  'Cormorant Garamond': 'b20b7d9626dd956b2c5e558692ad328b1f19e3275e2782db4fa07670d83f35e0',
  'EB Garamond': 'ef9512f92f6d579e5dc75af59a5a4b1b8b47d2eda89e00b954d44520e5369027',
}
const regions = {
  D01: { left: 1060, top: 55, width: 680, height: 267 },
  D04: { left: 795, top: 530, width: 445, height: 180 },
}
const threshold = 20
const approvedPixelLimits = { D01: 12500, D04: 4100 }

export function evaluateMaterialV2Typography(measurements) {
  const regions = Object.fromEntries(Object.entries(approvedPixelLimits).map(([id, limit]) => {
    const region = measurements[id]
    assert(Number.isSafeInteger(region?.above20) && region.above20 >= 0, 'Invalid pixel count for ' + id)
    return [id, { ...region, maxAllowedAbove20: limit, status: region.above20 > limit ? 'FAIL' : 'PASS' }]
  }))
  return { status: Object.values(regions).some(region => region.status === 'FAIL') ? 'FAIL' : 'PASS', regions }
}

async function get(origin, route) {
  assert(route.startsWith('/') && !route.startsWith('//'))
  const response = await fetch(origin + route, { redirect: 'error', signal: AbortSignal.timeout(10000) })
  assert(response.ok, route + ' returned ' + response.status)
  return response
}

async function catalog78() {
  const { id, version, data } = await (await get(production, '/api/tinix/collage-templates/78')).json()
  assert.equal(id, 78)
  return { id, version, layoutSha256: sha(JSON.stringify(data)) }
}

async function readProfiles(origin) {
  const { result } = await (await get(origin, '/design/fonts')).json()
  return Object.entries(fonts).map(([family, sha256]) => {
    const matches = result.list.filter(font => font.value === family)
    assert.equal(matches.length, 1, 'Expected one font in the API for ' + family)
    const { id, alias, value, woff, technical } = matches[0]
    const profile = JSON.parse(technical)
    assert(profile.version === 1 && profile.status === 'verified' && profile.browser_loaded &&
      profile.source_url === woff && Number.isFinite(profile.mtime_ms) && profile.bytes > 0,
    'Production font profile needs verification for ' + family)
    const url = profile.local_url || woff
    assert(/^\/static\/fonts\/[\w.-]+\.(?:ttf|otf|woff2?)$/i.test(url), 'Unsupported font URL for ' + family)
    return { id, alias, value, woff, technical, url, profile, sha256 }
  })
}

async function seedFonts(cwd, rows) {
  await mkdir(join(cwd, 'static/fonts'), { recursive: true })
  const db = new DatabaseSync(join(cwd, 'data/poster.db'))
  try {
    const insert = db.prepare('INSERT INTO fonts(id,alias,value,woff,technical) VALUES(?,?,?,?,?)')
    for (const row of rows) {
      const bytes = Buffer.from(await (await get(production, row.url)).arrayBuffer())
      assert.equal(bytes.length, row.profile.bytes, row.value + ' size')
      assert.equal(sha(bytes), row.sha256, row.value + ' SHA-256')
      const path = join(cwd, row.url.slice(1))
      await writeFile(path, bytes, { flag: 'wx' })
      const time = new Date(row.profile.mtime_ms)
      await utimes(path, time, time)
      insert.run(row.id, row.alias, row.value, row.woff, row.technical)
    }
  } finally {
    db.close()
  }
}

async function render(archive, origin, service, dist) {
  const require = createRequire(join(service, 'package.json'))
  const browser = await require('puppeteer').launch({ headless: true, protocolTimeout: 90000 })
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 1800, height: 1800, deviceScaleFactor: 1 })
    await page.setCacheEnabled(false)
    await page.setBypassServiceWorker(true)
    await page.setRequestInterception(true)
    page.on('request', request => {
      const url = request.url()
      return /^https?:/.test(url) && (!url.startsWith(origin + '/') || request.method() !== 'GET')
        ? request.abort() : request.continue()
    })
    await page.goto(origin + '/home', { waitUntil: 'domcontentloaded' })
    const picker = await page.waitForSelector('.top-nav input[accept=".zip,application/zip"]')
    const importerResponses = []
    page.on('response', response => {
      const url = new URL(response.url())
      if (url.origin === origin && !url.search && importerPath.test(url.pathname) &&
          response.request().resourceType() === 'script') {
        importerResponses.push(response)
      }
    })
    await picker.uploadFile(archive)
    try {
      await page.waitForSelector('#D04 .edit-text', { timeout: 25000 })
    } catch (error) {
      const notice = await page.$eval('.el-message--error', el => el.textContent).catch(() => '')
      throw new Error('Material v2 import failed: ' + (notice || error.message))
    }
    assert.equal(importerResponses.length, 1, 'Expected one importer bundle response from Chromium')
    const loadedImporter = importerResponses[0]
    assert.equal(loadedImporter.status(), 200, 'Importer bundle response status')
    assert(!loadedImporter.fromCache() && !loadedImporter.fromServiceWorker(), 'Importer must be loaded from the QA service')
    const path = new URL(loadedImporter.url()).pathname
    const sha256 = sha(await loadedImporter.buffer())
    const servedSha256 = sha(Buffer.from(await (await get(origin, path)).arrayBuffer()))
    const buildSha256 = sha(await readFile(join(dist, path.slice(1))))
    assert.equal(sha256, servedSha256, 'Chromium importer differs from the staged HTTP response')
    assert.equal(sha256, buildSha256, 'Chromium importer differs from the selected build')
    const importer = { path, sha256, servedSha256, buildSha256 }
    const layout = await page.evaluate(() =>
      JSON.parse(JSON.stringify(document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('widgetStore').dLayouts[0])))
    assert.equal(layout.layers.filter(layer => layer.type === 'w-text').length, 5)
    for (const [id, family, weight, fontStyle, rotation] of [
      ['D01', 'Cormorant Garamond', 660, 'oblique 7.69deg', 0],
      ['D04', 'EB Garamond', 490, 'oblique 5.71deg', -7],
    ]) {
      const layer = layout.layers.find(item => item.uuid === id)
      assert.equal(layer.fontClass.value, family, id + ' family')
      assert.equal(Number(layer.fontWeight), weight, id + ' weight')
      assert.equal(layer.fontStyle, fontStyle, id + ' font style')
      assert.equal(parseFloat(layer.rotate), rotation, id + ' layer rotation')
    }
    const response = await fetch(origin + '/api/tinix/collage-preview', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ layout }),
      signal: AbortSignal.timeout(30000), redirect: 'error',
    })
    assert(response.ok, 'Staged Draw job failed: ' + response.status)
    const { id } = await response.json()
    let finished
    await page.exposeFunction('loadFinishToInject', value => { finished = value })
    await page.goto(origin + '/draw?exportJob=' + encodeURIComponent(id) + '&index=0&hq=1&relaxed=1',
      { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('#D04 .edit-text', { timeout: 25000 })
    await page.evaluate(() => document.fonts.ready)
    for (let attempt = 0; finished === undefined && attempt < 300; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    assert.equal(finished, 'done', JSON.stringify(finished) || 'Draw did not finish')
    const draw = Buffer.from(await page.screenshot({ clip: { x: 0, y: 0, width: 1800, height: 1800 } }))
    return { draw, importer }
  } finally {
    await browser.close()
  }
}

export async function checkMaterialV2Fonts({ fixture, origin, service, cwd, dist }) {
  const archive = join(fixture, 'MATERIAL-V2-WINDOWS-QA-02', 'NHUNG_DIEU_ME_CAT_MATERIAL_V2_QA.zip')
  const zipSha256 = sha(await readFile(archive))
  assert.equal(zipSha256, '56f2be2c74cfe5cdae3e38807edebc5cd6f58e74bd022a37a912297cde4da94d', 'Bản 05 ZIP SHA-256')
  const reference = await readFile(join(fixture, 'POLAROID-VI-REVIEW-05', '01_DRAW.png'))
  const ownerDrawSha256 = sha(reference)
  assert.equal(ownerDrawSha256, 'c5b63c2c121e047b50bcfeecc4fea0790c4d5967dd33341f37d21363c549882d', 'Owner Draw SHA-256')
  const catalogBefore = await catalog78()
  const productionRows = await readProfiles(production)
  await seedFonts(cwd, productionRows)
  assert.deepEqual(await readProfiles(origin), productionRows, 'Staged font API differs from production')
  const { draw, importer } = await render(archive, origin, service, dist)
  const catalogAfter = await catalog78()
  assert.deepEqual(catalogAfter, catalogBefore, 'Catalog #78 changed during preflight')
  const sharp = createRequire(join(service, 'package.json'))('sharp')
  const results = {}
  for (const [id, box] of Object.entries(regions)) {
    const read = bytes => sharp(bytes).extract(box).toColourspace('srgb').removeAlpha().raw().toBuffer()
    const [expected, actual] = await Promise.all([read(reference), read(draw)])
    let above20 = 0, total = 0, maxChannel = 0
    for (let i = 0; i < expected.length; i += 3) {
      const red = Math.abs(expected[i] - actual[i])
      const green = Math.abs(expected[i + 1] - actual[i + 1])
      const blue = Math.abs(expected[i + 2] - actual[i + 2])
      const max = Math.max(red, green, blue)
      above20 += Number(max > threshold)
      total += red + green + blue
      maxChannel = Math.max(maxChannel, max)
    }
    results[id] = { box, pixels: box.width * box.height, above20, maeRgb: total / expected.length, maxChannel }
  }
  return {
    ...evaluateMaterialV2Typography(results),
    zipSha256, ownerDrawSha256, drawSha256: sha(draw), importer, scalePercent: 100, threshold,
    catalog78: { before: catalogBefore, after: catalogAfter },
    fontProfiles: productionRows.map(row => ({
      family: row.value, fontSha256: row.sha256, profileSha256: sha(row.technical), axes: row.profile.axes,
    })),
  }
}
