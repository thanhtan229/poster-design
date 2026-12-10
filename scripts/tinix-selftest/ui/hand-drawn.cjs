// [TINIX] Run the real Sticker → editor → project ZIP → print ZIP workflow.
const assert = require('node:assert/strict')
const { spawn, execFileSync } = require('node:child_process')
const { createHash } = require('node:crypto')
const { once } = require('node:events')
const fs = require('node:fs')
const net = require('node:net')
const path = require('node:path')
const { setTimeout: pause } = require('node:timers/promises')
const Database = require('../../../service/node_modules/better-sqlite3')
const sharp = require('../../../service/node_modules/sharp')

const root = path.resolve(__dirname, '../../..')
const service = path.join(root, 'service')
const installed = 'http://127.0.0.1:7001'
const stickerTitle = 'Hand-drawn · Trái tim'
const renamedTitle = 'Trái tim nhỏ'
const dimensions = { width: 1400, height: 900 }
const hash = bytes => createHash('sha256').update(bytes).digest('hex')

async function request(url, options = {}) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000), redirect: 'error', ...options })
  assert(response.ok, url + ' HTTP ' + response.status)
  return response
}

async function freePort() {
  const listener = net.createServer().listen(0, '127.0.0.1')
  await once(listener, 'listening')
  const { port } = listener.address()
  await new Promise(resolve => listener.close(resolve))
  return port
}

async function until(read, message, timeout = 20000) {
  const end = Date.now() + timeout
  while (Date.now() < end) {
    const value = await read()
    if (value) return value
    await pause(150)
  }
  throw new Error(message)
}

function start(script, args, cwd, env, log) {
  const fd = fs.openSync(log, 'w')
  try {
    return spawn(process.execPath, [script, ...args], { cwd, env: { ...process.env, ...env },
      stdio: ['ignore', fd, fd], windowsHide: true })
  } finally { fs.closeSync(fd) }
}

async function stop(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return
  const finished = once(child, 'exit')
  child.kill()
  await finished
}

async function ready(origin, route, child) {
  await until(async () => {
    assert.equal(child.exitCode, null, 'QA process exited for ' + origin)
    try { return Boolean((await fetch(origin + route, { signal: AbortSignal.timeout(800) })).ok) }
    catch { return false }
  }, 'QA server did not start: ' + origin)
}

async function mirrorSticker(directory) {
  // Only read the installed library card. Preserve its metadata and PNG bytes verbatim.
  const response = await request(installed + '/design/material?cate=png&page=1&pageSize=20&search=' + encodeURIComponent(stickerTitle))
  const sticker = (await response.json()).result.list.find(item => item.title === stickerTitle)
  assert(sticker, 'Installed Sticker collection is missing ' + stickerTitle)
  for (const url of new Set([sticker.url, sticker.thumb || sticker.url])) {
    assert.match(url, /^\/static\/[\w/-]+\.png$/i)
    const bytes = Buffer.from(await (await request(installed + url)).arrayBuffer())
    if (url === sticker.url && sticker.assetSha256) assert.equal(hash(bytes), sticker.assetSha256)
    const file = path.join(directory, url.slice(1))
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, bytes)
  }
  return sticker
}

async function photoFixture() {
  const width = 510
  const height = 515
  const photos = [['F01', 91, '#8cc9ed', '#447cb0'], ['F02', 799, '#eead87', '#b75144']]
  return Promise.all(photos.map(async ([uuid, left, sky, hill]) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${sky}"/><circle cx="115" cy="100" r="52" fill="#fff6a6"/><path fill="${hill}" d="M0 404 153 201 245 337 366 179 510 381V515H0Z"/></svg>`
    const png = await sharp(Buffer.from(svg)).png().toBuffer()
    return { uuid, name: uuid, type: 'w-image', parent: '-1', left, top: 165, width, height, opacity: 1, rotate: 0, zoom: 1,
      transform: '', imgUrl: 'data:image/png;base64,' + png.toString('base64'), fit: 'cover', slot: true, templateRole: 'photo',
      printRole: 'raised', printGroup: uuid, cutOuterOnly: true, record: { width, height, minWidth: 10, minHeight: 10, dir: 'all' } }
  }))
}

const state = page => page.evaluate(() => {
  const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
  return JSON.parse(JSON.stringify(pinia._s.get('widgetStore').dLayouts[0]))
})

async function clickText(page, selector, value, exact = true) {
  const handle = await page.waitForFunction((selector, value, exact) =>
    [...document.querySelectorAll(selector)].find(node => node.offsetWidth &&
      (exact ? node.textContent.trim() === value : node.textContent.trim().includes(value))),
  { timeout: 15000 }, selector, value, exact)
  try { await handle.asElement().evaluate(node => node.click()) }
  finally { await handle.dispose() }
}

const center = (page, selector) => page.$eval(selector, node => {
  const bounds = node.getBoundingClientRect()
  return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }
})

async function drag(page, from, to, fromLibrary = false) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  if (fromLibrary) await page.waitForSelector('.drag_active')
  await page.mouse.move(to.x, to.y, { steps: 16 })
  await page.mouse.up()
}

async function fileMenu(page, command) {
  await clickText(page, '.top-nav .operation-item', 'Tệp')
  await clickText(page, '.el-dropdown-menu__item', command)
}

async function renameSticker(page, api, card) {
  const menu = `.asset-library__results .asset-card:has(${card}) .lib-menu__btn`
  await page.click(menu)
  await clickText(page, '.el-dropdown-menu__item', 'Sửa thông tin')
  const dialog = '.el-dialog:has(.el-form)'
  const input = await page.waitForSelector(dialog + ' input[maxlength="100"]', { visible: true })
  await input.focus()
  await page.keyboard.down('Control')
  await page.keyboard.press('a')
  await page.keyboard.up('Control')
  await page.keyboard.sendCharacter(renamedTitle)
  const saved = page.waitForResponse(response =>
    response.url() === api + '/api/tinix/library/material/update' && response.request().method() === 'POST')
  await clickText(page, dialog + ' button', 'Lưu')
  const response = await saved
  assert(response.ok(), await response.text())
  const { asset } = await response.json()
  assert.equal(asset.title, renamedTitle)
  assert.equal(asset.collection, 'hand-drawn')
  await page.waitForSelector(dialog, { hidden: true })
  return asset
}

async function downloads(page, directory) {
  await page.evaluateOnNewDocument(() => {
    window.showSaveFilePicker = undefined
    window.showOpenFilePicker = undefined
  })
  const cdp = await page.createCDPSession()
  await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: directory })
}

const download = (directory, suffix) => until(() => {
  const match = fs.readdirSync(directory).find(name => name.endsWith(suffix))
  return match && path.join(directory, match)
}, 'Download missing: ' + suffix)

function assertInside(layer, frame) {
  assert(layer.left >= frame.left && layer.top >= frame.top &&
    layer.left + layer.width <= frame.left + frame.width && layer.top + layer.height <= frame.top + frame.height,
  `Ink must be inside ${frame.uuid}`)
}

const footprint = layer => [layer.left, layer.top, layer.width, layer.height, layer.rotate]

async function reopen(browser, original, frontend, fixtureId, zip, inkId) {
  await original.close()
  const page = await browser.newPage()
  await page.setViewport({ width: 1660, height: 1250 })
  await downloads(page, path.dirname(zip))
  await page.goto(frontend + '/home?id=' + fixtureId, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('#F02 img.target')
  assert(!(await state(page)).layers.some(layer => layer.uuid === inkId))
  const chooser = page.waitForFileChooser({ timeout: 15000 })
  await fileMenu(page, 'Mở dự án…')
  await (await chooser).accept([zip])
  await page.waitForSelector(`[data-uuid="${inkId}"] img.target`, { visible: true, timeout: 30000 })
  return page
}

const cutPaths = svg => [...svg.matchAll(/<g id="Cat"[^>]*>([\s\S]*?)<\/g>/g)]
  .flatMap(group => [...group[1].matchAll(/<path d="([^"]+)"/g)].map(match => match[1])).sort()

async function printBundle(page, api, baselineId, inkId, out) {
  const dialog = '.print-bundle-dialog'
  const endpoint = api + '/api/tinix/collage-print'
  await clickText(page, '.top-nav button', 'Xuất')
  await clickText(page, '[role="radio"]', 'Bộ tờ in cắt dán', false)
  await clickText(page, 'button', 'Tiếp tục')
  await page.waitForSelector(dialog, { visible: true })
  await clickText(page, dialog + ' label', 'In sơ đồ ráp trên tờ nền')
  const reply = page.waitForResponse(r => r.url() === endpoint && r.request().method() === 'POST', { timeout: 45000 })
  await clickText(page, dialog + ' button', 'Kiểm tra và tạo ảnh xem trước')
  const response = await reply
  const config = await response.json()
  assert(response.ok(), JSON.stringify(config))
  const job = endpoint + '/' + config.id
  const layout = JSON.parse((await (await request(job + '/data')).json()).data)
  const occurrences = layout.slice(0, -1).flatMap((sheet, index) =>
    sheet.layers.filter(layer => layer.uuid === inkId).map(layer => ({ index, layer })))
  assert.equal(occurrences.length, 1)
  const [{ index, layer }] = occurrences
  const placement = config.packing.placements.find(p => p.unitId === 'F02')
  assert.equal(index, placement.sheet + 1)
  assert.equal(layer.printGroup, 'F02')
  assertInside(layer, layout[index].layers.find(layer => layer.uuid === 'F02'))
  assert.deepEqual(config.packing.placements.map(p => p.unitId).sort(), ['F01', 'F02'])

  await page.waitForFunction(dialog => {
    const el = document.querySelector(dialog)
    return Boolean(el?.querySelector('.bundle-render-stats')) ||
      Boolean(el?.querySelector('[role="alert"]')?.textContent.trim())
  }, { timeout: 105000 }, dialog)
  const error = await page.$eval(dialog + ' [role="alert"]', el => el.textContent.trim())
  assert.equal(error, '')
  const assembly = (await (await request(job + '/assembly')).json()).rows
  assert.deepEqual(assembly.map(row => row.unitId).sort(), ['F01', 'F02'])
  const row = assembly.find(entry => entry.unitId === 'F02')
  assert.equal(row.sheet, index)
  assert.deepEqual(row.warnings, [])
  await page.screenshot({ path: path.join(out, '04-print-dialog.png') })
  await clickText(page, dialog + ' label', 'Người làm xác nhận đã xem tờ nền', false)
  await clickText(page, dialog + ' button', 'Tải bộ JPG (ZIP)')
  const zip = await download(out, '-bo-in.zip')
  const extracts = path.join(out, 'print')
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    'Expand-Archive -LiteralPath $env:TINIX_QA_ZIP -DestinationPath $env:TINIX_QA_EXTRACT'],
  { env: { ...process.env, TINIX_QA_ZIP: zip, TINIX_QA_EXTRACT: extracts }, windowsHide: true })
  const jpg = config.names[index]
  const svg = jpg.replace('02_chi_tiet_cat_', '02_duong_cat_').replace(/\.jpg$/, '.svg')
  assert((await sharp(path.join(extracts, jpg)).metadata()).format === 'jpeg')
  assert.match(fs.readFileSync(path.join(extracts, '04_danh_sach_rap.txt'), 'utf8'), new RegExp(row.number + ' · F02'))
  const actualPaths = cutPaths(fs.readFileSync(path.join(extracts, svg), 'utf8'))
  const options = JSON.parse(response.request().postData()).options
  const base = await (await request(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ designId: baselineId, pageIndex: 0, options }) })).json()
  try {
    assert.deepEqual(config.packing.placements, base.packing.placements)
    const baselineSvg = await (await request(endpoint + '/' + base.id + '/cut/' + index)).text()
    assert.deepEqual(actualPaths, cutPaths(baselineSvg), 'F02 must keep the original outer cut')
    assert.equal(actualPaths.length, 2, 'Only the two photo rectangles have cut outlines')
  } finally { await request(endpoint + '/' + base.id, { method: 'DELETE' }) }
  return { assembly: row, cutOutlines: actualPaths.length, outerCutUnchanged: true, occurrences: occurrences.length, jpg, svg }
}

module.exports = async function handDrawn(browser, artifactDir, testName) {
  assert.equal(process.platform, 'win32', 'Run this case in Windows QA')
  const clickRenamed = testName === 'renamed-sticker-click'
  const out = fs.mkdtempSync(path.join(artifactDir, `hand-drawn-${testName}-`))
  const sandbox = path.join(out, 'sandbox')
  fs.mkdirSync(sandbox)
  const apiPort = await freePort()
  const api = 'http://127.0.0.1:' + apiPort
  let backend, page
  const errors = []
  try {
    const sticker = await mirrorSticker(sandbox)
    const dist = path.join(out, 'dist')
    const artifact = process.env.TINIX_HAND_DRAWN_QA_DIST
    if (artifact) {
      fs.cpSync(path.resolve(artifact), dist, { recursive: true, errorOnExist: true, force: false })
    } else {
      const build = start(path.join(root, 'node_modules/vite/bin/vite.js'),
        ['build', '--outDir', dist], root, { VITE_API_URL: '' }, path.join(sandbox, 'build.log'))
      const [status] = await once(build, 'exit')
      assert.equal(status, 0, 'QA frontend build failed')
    }
    const buildSha256 = hash(fs.readFileSync(path.join(dist, 'index.html')))
    backend = start(path.join(service, 'node_modules/ts-node/dist/bin.js'),
      ['--project', path.join(service, 'tsconfig.json'), '--transpile-only', path.join(service, 'src/main.ts')], sandbox,
      { PORT: String(apiPort), NODE_ENV: 'development', TINIX_DRAW_URL: api + '/draw', TINIX_SERVE_DIST: '1' },
      path.join(sandbox, 'backend.log'))
    await ready(api, '/home', backend)
    const served = await request(api + '/home')
    assert.equal(hash(Buffer.from(await served.arrayBuffer())), buildSha256)
    const photos = await photoFixture()
    const db = new Database(path.join(sandbox, 'data/poster.db'))
    let fixtureId, baselineId
    try {
      const asset = clickRenamed ? { ...sticker, collection: 'hand-drawn' } : sticker
      db.prepare('INSERT OR REPLACE INTO materials(cate,list) VALUES(?,?)').run('png', JSON.stringify([asset]))
      const global = { ...dimensions, uuid: '-1', type: 'page', name: 'QA', left: 0, top: 0, opacity: 1, tag: 0, record: {},
        backgroundColor: '#fff', dpi: 254, collage: true }
      const seed = db.prepare('INSERT INTO designs(user_id,title,data,width,height) VALUES(0,?,?,?,?)')
      const data = JSON.stringify([{ global, layers: photos }])
      fixtureId = Number(seed.run('QA Hand-drawn F01 F02', data, dimensions.width, dimensions.height).lastInsertRowid)
      if (!clickRenamed) baselineId = Number(seed.run('QA original cut outlines', data, dimensions.width, dimensions.height).lastInsertRowid)
    } finally { db.close() }

    page = await browser.newPage()
    page.on('pageerror', e => errors.push(e.message))
    await page.setViewport({ width: 1660, height: 1250 })
    await downloads(page, out)
    await page.goto(api + '/home?id=' + fixtureId, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('#F02 img.target', { timeout: 30000 })
    await page.waitForFunction(() => [...document.querySelectorAll('#page-design-canvas img.target')].every(img => img.complete && img.naturalWidth))
    assert.deepEqual((await state(page)).layers.map(layer => layer.uuid), ['F01', 'F02'])
    await clickText(page, '#widget-panel .classify-item p', 'Chất liệu')
    const library = '#widget-panel .asset-library'
    await clickText(page, library + ' .types__header > span:first-child', 'Sticker, loại hình ảnh')
    const cards = library + ' .asset-library__results .asset-card__select'
    const card = cards + '[title="' + stickerTitle + '"]'
    await page.waitForSelector(card, { visible: true })
    const asset = clickRenamed ? await renameSticker(page, api, `.asset-card__select[title="${stickerTitle}"]`) : sticker
    if (clickRenamed) {
      await page.waitForSelector(card, { hidden: true })
      const renamed = await page.waitForSelector(cards + '[title="' + renamedTitle + '"]', { visible: true })
      await renamed.click()
    } else {
      await page.type(library + ' form input', 'Hand-drawn')
      const searched = page.waitForResponse(response => {
        const url = new URL(response.url())
        return response.ok() && url.pathname === '/design/material' && url.searchParams.get('search') === 'Hand-drawn'
      })
      await page.keyboard.press('Enter')
      await searched
      await page.waitForSelector(card, { visible: true })
      await drag(page, await center(page, card), await center(page, '#F01'), true)
    }

    await page.waitForSelector('#ink-print-surface', { visible: true, timeout: 7000 })
    const inserted = await state(page)
    const ink = inserted.layers.find(layer => layer.uuid !== 'F01' && layer.uuid !== 'F02')
    assert.equal(inserted.layers.length, 3)
    assert.equal(ink.materialCollection, 'hand-drawn')
    assert.equal(ink.libraryRef.url, asset.url)
    assert.equal(ink.layerName, asset.title)
    assert.equal(ink.parent, '-1')
    assert.equal(ink.printGroup, undefined)
    const readSlots = layout => layout.layers.filter(layer => layer.slot)
      .map(layer => ({ uuid: layer.uuid, imgUrl: layer.imgUrl, footprint: footprint(layer), printGroup: layer.printGroup }))
    assert.deepEqual(readSlots(inserted), readSlots({ layers: photos }))
    if (!clickRenamed) assertInside(ink, photos[0])
    const initialGroup = clickRenamed ? 'F02' : 'F01'
    await page.select('#ink-print-surface', initialGroup)
    await clickText(page, '#style-panel button', 'Xác nhận đổi bề mặt')
    const getInk = async () => (await state(page)).layers.find(layer => layer.uuid === ink.uuid)
    assert.equal((await getInk()).printGroup, initialGroup)
    await page.screenshot({ path: path.join(out, clickRenamed ? '01-before-reopen.png' : '01-inserted-on-F01.png') })

    const inkSelector = `[data-uuid="${ink.uuid}"]`
    if (!clickRenamed) {
      await drag(page, await center(page, inkSelector), await center(page, '#F02'))
      await page.waitForSelector('.el-dialog .ink-surface', { visible: true })
      assert.equal((await getInk()).printGroup, 'F01')
      await page.screenshot({ path: path.join(out, '02-proposed-F02.png') })
      await clickText(page, '.el-dialog button', 'Chuyển sang F02')
    }
    const moved = await getInk()
    assert.equal(moved.printGroup, 'F02')
    if (!clickRenamed) assertInside(moved, photos[1])
    await fileMenu(page, 'Lưu dự án')
    const zip = await download(out, '.tinix.zip')
    page = await reopen(browser, page, api, fixtureId, zip, ink.uuid)
    page.on('pageerror', e => errors.push(e.message))
    const reopened = await getInk()
    assert.deepEqual(footprint(reopened), footprint(moved))
    assert.equal(reopened.materialCollection, 'hand-drawn')
    assert.equal(reopened.printGroup, 'F02')
    assert.equal(reopened.layerName, asset.title)
    assert.deepEqual(readSlots(await state(page)), readSlots(inserted))
    const point = await center(page, inkSelector)
    await page.mouse.click(point.x, point.y)
    await page.waitForSelector('#ink-print-surface', { visible: true })
    assert.equal(await page.$eval('#ink-print-surface', el => el.value), 'F02')
    await page.screenshot({ path: path.join(out, clickRenamed ? '02-after-reopen.png' : '03-reopened-F02.png') })

    let result
    if (clickRenamed) {
      await page.keyboard.press('ArrowRight')
      const edited = await until(async () => {
        const live = await getInk()
        return live.left > reopened.left && live
      }, 'Could not nudge only the selected sticker after reopening')
      assert.equal(edited.printGroup, 'F02')
      assert.deepEqual(readSlots(await state(page)), readSlots(inserted))
      result = { renamedFrom: sticker.title, collection: asset.collection, independentlyEditable: true }
    } else {
      result = { confirmedOnly: true, print: await printBundle(page, api, baselineId, ink.uuid, out) }
    }
    assert.deepEqual(errors, [], 'Uncaught browser errors')
    const receipt = { asset: { title: asset.title, sha256: asset.assetSha256, libraryCategory: 'png' },
      buildSha256,
      fixture: photos.map(photo => photo.uuid), layer: ink.uuid, initialGroup, finalGroup: 'F02',
      reopenedGeometry: footprint(reopened), ...result }
    fs.writeFileSync(path.join(out, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n')
    console.log('Evidence:', out)
  } catch (error) {
    if (page && !page.isClosed()) await page.screenshot({ path: path.join(out, 'failure.png') }).catch(() => {})
    throw new Error(`${error.message} (evidence: ${out})`, { cause: error })
  } finally { await stop(backend) }
}
