/* [TINIX] Exercise native editor replacement and project Save/Reopen while keeping production writes isolated. */
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const fs = require('node:fs/promises')
const http = require('node:http')
const path = require('node:path')
const { Readable } = require('node:stream')
const { parseArgs } = require('node:util')
const { setTimeout: delay } = require('node:timers/promises')
const express = require('../../service/node_modules/express')
const puppeteer = require('../../service/node_modules/puppeteer')
const sharp = require('../../service/node_modules/sharp')

const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const prefix = '/static/user/subject-replacement-qa-'
const cotton = { style: 'cotton', mm: 1, color: '#eadcc3' }
const legacy = { style: 'solid', mm: 2.5, color: '#ffffff' }
const archiveSha = '4647dcb61acc053a63f623a21b9bb2b2b7ee395ede9a0877e3d1729ee6acaf74'
const subject = layout => layout.layers.find(w => w.uuid === 'SUBJECT')
const otherLayers = layout => layout.layers.filter(w => w.uuid !== 'SUBJECT')

async function get(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) })
  assert(response.ok, `GET ${new URL(url).pathname}: ${response.status}`)
  return response
}

async function lock(app, archive) {
  const catalog = await Promise.all([76, 88].map(id => get(`${app}/api/tinix/collage-templates/${id}`).then(r => r.json())))
  assert.deepEqual(catalog.map(row => row.id), [76, 88])
  return {
    rows: catalog,
    hashes: {
      catalog: catalog.map(({ id, version, data }) => ({ id, version, sha256: sha(JSON.stringify(data)) })),
      archive: sha(await fs.readFile(archive)),
    },
  }
}

async function makeFixtures() {
  const shapes = [
    '<circle cx="250" cy="100" r="68" fill="#a75f48"/><path fill="#154b55" d="M183 170 L315 170 435 243 398 303 326 267 346 551 162 551 176 267 82 324 47 264Z"/>',
    '<circle cx="205" cy="105" r="59" fill="#ad6f54"/><path fill="#466745" d="M145 168 L257 168 358 223 339 277 271 249 287 439 244 607 181 600 194 463 145 598 83 584 114 420 103 247 39 305 19 251Z"/>',
  ]
  const sizes = [[485, 580], [390, 634]]
  return Promise.all(shapes.map((shape, i) => {
    const [width, height] = sizes[i]
    return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${shape}</svg>`))
      .png().toBuffer().then(bytes => ({ url: prefix + 'fixture-' + i + '.png', width, height, bytes }))
  }))
}

async function startGateway({ app, dist, fixtures }) {
  const assets = new Map()
  const sources = new Map(fixtures.map(({ url, bytes }) => [url, bytes]))
  const local = dist && express.static(dist)
  const json = (res, value) => res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(value))
  const store = bytes => {
    const url = prefix + sha(bytes) + '.png'
    assets.set(url, bytes)
    return url
  }
  let catalog
  let layouts
  let restored = []
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, app)
    const p = url.pathname
    try {
      if (req.method === 'GET' && p === '/api/tinix/collage-templates') return json(res, { list: [catalog] })
      if (req.method === 'GET' && p === '/design/user/image') {
        return json(res, { code: 200, result: { list: fixtures.map(({ bytes, ...entry }, id) => ({ id, ...entry })), total: fixtures.length } })
      }
      if (req.method === 'GET' && p === '/api/tinix/collage-print/subject-qa/data') return json(res, { data: JSON.stringify(layouts) })
      if (req.method === 'GET' && p.startsWith(prefix)) {
        const file = assets.get(p) || sources.get(p)
        return file ? res.writeHead(200, { 'Content-Type': 'image/png' }).end(file) : res.writeHead(404).end()
      }
      if (!['GET', 'HEAD'].includes(req.method)) {
        const request = new Request(url, { method: req.method, headers: req.headers, body: Readable.toWeb(req), duplex: 'half' })
        if (req.method === 'POST' && p === '/api/file/upload') {
          const file = (await request.formData()).get('file')
          assert(file instanceof Blob && file.type === 'image/png')
          const fileUrl = store(Buffer.from(await file.arrayBuffer()))
          return json(res, { code: 200, result: { url: fileUrl } })
        }
        if (req.method === 'POST' && p === '/api/tinix/local-assets/missing') {
          const { paths } = await request.json()
          return json(res, { missing: paths.filter(asset => asset.startsWith(prefix) && !assets.has(asset)) })
        }
        if (req.method === 'PUT' && p === '/api/tinix/local-asset') {
          const bytes = Buffer.from(await request.arrayBuffer())
          assert.equal(prefix + sha(bytes) + '.png', url.searchParams.get('path'))
          restored.push(store(bytes))
          return json(res, { ok: true })
        }
        return res.writeHead(204).end()
      }
      if (local && !/^\/(?:static|api|design)\//.test(p)) {
        return local(req, res, () => res.writeHead(200, { 'Content-Type': 'text/html' }).end(indexBytes))
      }
      const upstream = http.request(url, { method: req.method, agent: false }, response => {
        res.writeHead(response.statusCode, response.headers)
        response.pipe(res)
      })
      upstream.on('error', err => { if (!res.headersSent) res.writeHead(502); res.end(err.message) })
      upstream.end()
    } catch (error) {
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ message: error.message }))
    }
  })
  const indexBytes = dist && await fs.readFile(path.join(dist, 'index.html'))
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    setCatalog: row => { catalog = row },
    setDraw: layout => { layouts = [layout] },
    clearAssets: () => { assets.clear(); restored = [] },
    restoredAssets: () => [...restored],
    close: () => new Promise(resolve => server.close(resolve)),
  }
}

async function editorPage(context, origin, route = '/home', viewport = { width: 1700, height: 1250 }) {
  const page = await context.newPage()
  await page.setViewport({ ...viewport, deviceScaleFactor: 1 })
  await page.evaluateOnNewDocument(() => { window.showSaveFilePicker = undefined; window.showOpenFilePicker = undefined })
  await page.setRequestInterception(true)
  page.on('request', req => {
    const url = new URL(req.url())
    return url.origin === origin || ['data:', 'blob:'].includes(url.protocol) ? req.continue() : req.abort()
  })
  let drawResult
  if (route.startsWith('/draw')) await page.exposeFunction('loadFinishToInject', result => { drawResult = result })
  await page.goto(origin + route, { waitUntil: 'domcontentloaded', timeout: 60000 })
  if (route.startsWith('/draw')) {
    for (let i = 0; drawResult === undefined && i < 680; i++) await delay(100)
    assert.equal(drawResult, 'done', 'Draw did not finish: ' + JSON.stringify(drawResult))
  }
  return page
}

async function press(page, selector, label) {
  const button = await page.waitForFunction((s, text) =>
    [...document.querySelectorAll(s)].find(el => el.offsetWidth && el.textContent.trim() === text), { timeout: 15000 }, selector, label)
  await button.asElement().evaluate(el => el.click())
}

const snapshot = page => page.evaluate(() => {
  const stores = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s
  return JSON.parse(JSON.stringify(stores.get('widgetStore').dLayouts[stores.get('canvasStore').dCurrentPage]))
})

async function ready(page) {
  try {
    await page.waitForSelector('#D04 .edit-text', { timeout: 23000 })
  } catch (error) {
    const messages = await page.$$eval('.el-message, .el-message-box', els => els.map(el => el.textContent.trim()))
    throw new Error([error.message, ...messages].join(' | '))
  }
  await page.waitForFunction(() => document.querySelector('#SUBJECT img')?.naturalWidth > 0)
  await page.evaluate(() => document.fonts.ready.then(() => true))
}

async function save(page, folder) {
  await fs.mkdir(folder)
  const session = await page.createCDPSession()
  await session.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: folder })
  await page.keyboard.down('Control')
  await page.keyboard.press('s')
  await page.keyboard.up('Control')
  for (let i = 0; i < 180; i++) {
    const name = (await fs.readdir(folder)).find(n => n.endsWith('.tinix.zip'))
    if (name) return path.join(folder, name)
    await delay(200)
  }
  throw Error('Save did not download a project ZIP')
}

function confirmDiscard(page) {
  void page.waitForFunction(() => [...document.querySelectorAll('.el-message-box button')].find(
    el => el.textContent.includes('Bỏ thay đổi và tiếp tục')), { timeout: 10000 })
    .then(button => button.asElement().evaluate(el => el.click())).catch(() => undefined)
}

async function reopen(context, origin, file) {
  const page = await editorPage(context, origin)
  await press(page, '.top-nav .operation-item', 'Tệp')
  const chooser = page.waitForFileChooser({ timeout: 10000 })
  await press(page, '.el-dropdown-menu__item', 'Mở dự án…')
  confirmDiscard(page)
  await (await chooser).accept([file])

  await ready(page)
  return page
}

const selectSubject = page => page.evaluate(() => {
  const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
  pinia._s.get('widgetStore').selectWidget({ uuid: 'SUBJECT' })
})

async function setCotton(page) {
  await selectSubject(page)
  const range = '.sticker-border input[type=range]'
  await page.waitForSelector(range, { visible: true })
  await page.$eval(range, el => {
    el.value = '1'
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await page.waitForFunction(() => !document.querySelector('.sticker-border fieldset:disabled') &&
    document.querySelector('.sticker-border small')?.textContent.trim() === '1 mm')
  assert.deepEqual(subject(await snapshot(page)).subjectBorder, cotton)
}

async function replace(page, fixture, previous) {
  await selectSubject(page)
  await press(page, '#w-image-style button', 'Thay ảnh')
  const image = await page.waitForFunction(url =>
    [...document.querySelectorAll('.el-dialog img')].find(el => el.getAttribute('src')?.endsWith(url)),
  { timeout: 20000 }, fixture.url)
  await image.asElement().evaluate(el => el.click())
  await page.waitForFunction(old => {
    const stores = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s
    return stores.get('widgetStore').dWidgets.find(w => w.uuid === 'SUBJECT')?.imgUrl !== old
  }, { timeout: 30000 }, previous)
  return snapshot(page)
}

async function draw(context, gateway, layout, file) {
  gateway.setDraw(layout)
  const { width, height } = layout.global
  const page = await editorPage(context, gateway.origin, '/draw?exportJob=subject-qa&hq=1&relaxed=1', { width, height })
  try {
    return sha(await page.screenshot({ path: file, clip: { x: 0, y: 0, width, height } }))
  } finally { await page.close() }
}

async function examine(origin, layer, expected, preset) {
  const { style, mm, color, ...geometry } = layer.stickerBorder
  assert.deepEqual({ style, mm, color }, expected)
  assert.deepEqual(layer.subjectBorder, preset)
  const img = Buffer.from(await (await get(origin + layer.imgUrl)).arrayBuffer())
  const clean = Buffer.from(await (await get(origin + geometry.baseUrl)).arrayBuffer())
  const { data: pixels, info } = await sharp(img).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { data: source, info: size } = await sharp(clean).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  assert.deepEqual([size.width, size.height, info.width, info.height],
    [geometry.natW, geometry.natH, geometry.outW, geometry.outH])
  const colors = new Map()
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const sx = x + geometry.offX
      const sy = y + geometry.offY
      if (sx >= 0 && sx < size.width && sy >= 0 && sy < size.height && source[(sy * size.width + sx) * 4 + 3]) continue
      const i = (y * info.width + x) * 4
      if (pixels[i + 3] !== 255) continue
      const key = pixels[i] * 65536 + pixels[i + 1] * 256 + pixels[i + 2]
      colors.set(key, (colors.get(key) || 0) + 1)
    }
  }
  assert(colors.size, 'No opaque pixels in the border around the new cutout')
  const [dominant] = [...colors].sort((a, b) => b[1] - a[1])[0]
  if (expected.style === 'solid') assert.equal(dominant, 0xffffff)
  else assert(colors.size > 15 && !colors.has(0xffffff), 'Expected varied cotton tones')
  return { stickerBorder: { style, mm, color }, subjectBorder: preset ?? null,
    imageSha256: sha(img), cutoutSha256: sha(clean), dominantRgb: '#' + dominant.toString(16).padStart(6, '0'),
    borderColors: colors.size, nominalPagePixels: layer.cutInset * 2 }
}

async function checkCase({ browser, gateway, row, fixtures, output, explicit }) {
  const name = explicit ? 'cotton' : 'legacy'
  const expected = explicit ? cotton : legacy
  const preset = explicit ? cotton : undefined
  const context = await browser.createBrowserContext()
  try {
    const copy = structuredClone(row)
    if (!explicit) {
      const layer = subject(copy.data)
      delete layer.subjectBorder
      delete layer.stickerBorder
      layer.templateBorderMm = legacy.mm
    }
    gateway.setCatalog(copy)
    gateway.clearAssets()
    let page = await editorPage(context, gateway.origin)
    const tile = await page.waitForFunction(name =>
      [...document.querySelectorAll('.tpl-tile')].find(el => el.offsetWidth && el.title.startsWith(name)), {}, row.name)
    confirmDiscard(page)
    await tile.asElement().scrollIntoView()
    await tile.asElement().evaluate(el => el.click())
    await ready(page)
    const opened = await snapshot(page)
    assert.equal(subject(opened).imgUrl, subject(row.data).imgUrl)
    const seed = await save(page, path.join(output, name + '-initial'))
    await page.close()
    page = await reopen(context, gateway.origin, seed)
    if (explicit) await setCotton(page)
    else assert.equal(subject(await snapshot(page)).templateBorderMm, legacy.mm)
    const initial = await snapshot(page)
    const first = await replace(page, fixtures[0], subject(initial).imgUrl)
    const layer = subject(first)
    const before = await examine(gateway.origin, layer, expected, preset)
    assert.notEqual(layer.imgUrl, subject(initial).imgUrl)
    assert.deepEqual(otherLayers(first), otherLayers(opened))
    const drawBefore = await draw(context, gateway, first, path.join(output, name + '-before.png'))
    const file = await save(page, path.join(output, name + '-saved'))
    await page.close()

    // Force the editor to restore both PNGs from the project ZIP rather than from the upload cache.
    gateway.clearAssets()
    page = await reopen(context, gateway.origin, file)
    const loaded = await snapshot(page)
    const reopened = subject(loaded)
    const after = await examine(gateway.origin, reopened, expected, preset)
    assert.deepEqual(after, before)
    assert.equal(reopened.imgUrl, layer.imgUrl)
    assert.deepEqual(reopened.stickerBorder, layer.stickerBorder)
    assert.equal(reopened.templateBorderMm, subject(initial).templateBorderMm)
    assert.deepEqual(gateway.restoredAssets().sort(), [layer.imgUrl, layer.stickerBorder.baseUrl].sort())
    assert.deepEqual(otherLayers(loaded), otherLayers(opened))
    const drawFile = path.join(output, name + '-reopened.png')
    const drawAfter = await draw(context, gateway, loaded, drawFile)
    assert.equal(drawAfter, drawBefore, 'Draw differs after Save/Reopen')
    const photoSlots = loaded.layers.filter(w => w.templateRole === 'photo' && w.slot).map(w => w.uuid)
    const liveText = loaded.layers.filter(w => w.type === 'w-text').map(w => w.uuid)
    assert.deepEqual(photoSlots, ['F01-photo', 'F02-photo', 'F03-photo', 'F04-photo'])
    assert.deepEqual(liveText, ['D01', 'D02', 'D03', 'D04', 'D05'])
    const crop = {
      left: Math.max(0, Math.round(reopened.left + reopened.width / 2 - 160)),
      top: Math.max(0, Math.floor(reopened.top) - 12), width: 320, height: 215,
    }
    await sharp(drawFile).extract(crop).png().toFile(path.join(output, name + '-crop-100.png'))
    const again = await replace(page, fixtures[1], reopened.imgUrl)
    const second = await examine(gateway.origin, subject(again), expected, preset)
    assert.notEqual(second.cutoutSha256, before.cutoutSha256)
    assert.deepEqual(otherLayers(again), otherLayers(opened))
    return { status: 'PASS', before, after, second, drawBefore, drawAfter, crop, photoSlots, liveText,
      templateBorderMm: reopened.templateBorderMm, restoredAssets: 2, projectSha256: sha(await fs.readFile(file)) }
  } finally { await context.close() }
}

async function main() {
  const { values } = parseArgs({ options: {
    app: { type: 'string', default: 'http://127.0.0.1:7001' },
    dist: { type: 'string' }, out: { type: 'string' }, archive: { type: 'string' }, build: { type: 'string' },
  } })
  const target = new URL(values.app)
  assert.equal(target.href, target.origin + '/')
  assert(target.protocol === 'http:' && target.hostname === '127.0.0.1' && target.port, 'Expected an explicit localhost origin')
  assert(values.out && values.archive, 'Supply --out and --archive')
  assert(/^[a-f0-9]{64}$/.test(values.build), 'Supply the expected index SHA-256 via --build')
  const output = path.resolve(values.out)
  await fs.mkdir(output, { recursive: true })
  const app = target.origin
  const start = await lock(app, values.archive)
  assert.equal(start.hashes.archive, archiveSha)
  const fixtures = await makeFixtures()
  const gateway = await startGateway({ app, dist: values.dist, fixtures })
  const result = { status: 'FAIL', source: values.dist ? 'staged' : 'served', build: values.build, before: start.hashes, cases: {} }
  let browser
  try {
    assert.equal(sha(Buffer.from(await (await get(gateway.origin + '/home')).arrayBuffer())), values.build)
    browser = await puppeteer.launch({ headless: true, protocolTimeout: 120000 })
    for (const explicit of [true, false]) {
      const key = explicit ? 'cotton' : 'legacy'
      try {
        result.cases[key] = await checkCase({ browser, gateway, row: start.rows[1], fixtures, output, explicit })
        console.log(`[SUBJECT] ${key} PASS`)
      } catch (error) {
        result.cases[key] = { status: 'FAIL', error: error.message }
        console.error(`[SUBJECT] ${key} FAIL`, error.stack)
      }
    }
    result.after = (await lock(app, values.archive)).hashes
    assert.deepEqual(result.after, result.before, 'Protected catalog or archive changed')
    assert.equal(sha(Buffer.from(await (await get(gateway.origin + '/home')).arrayBuffer())), values.build)
    assert(Object.values(result.cases).every(value => value.status === 'PASS'), 'One or more editor cases failed')
    result.status = 'PASS'
  } catch (error) {
    result.error = error.message
    throw error
  } finally {
    if (browser) await browser.close()
    await gateway.close()
    await fs.writeFile(path.join(output, 'subject-qa.json'), JSON.stringify(result, null, 2) + '\n')
  }
}

main().catch(error => { console.error(error.stack); process.exitCode = 1 })
