// [TINIX] Exercise the current File menu and catalog on a disposable SQLite copy.
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const puppeteer = require('../service/node_modules/puppeteer')
const DB = require('../service/node_modules/better-sqlite3')

const app = new URL(process.env.TINIX_APP_URL || 'http://127.0.0.1:7012')
assert(app.protocol === 'http:' && app.hostname === '127.0.0.1' && app.port && app.port !== '7001',
  'Run this test against a separate loopback service')
assert(process.env.TINIX_TEST_DB, 'Set TINIX_TEST_DB to the disposable SQLite copy used by the test service')
const catalogPath = '/api/tinix/collage-templates'
const timeout = 45000

async function catalogRequest(path = catalogPath, method = 'GET') {
  const response = await fetch(app.origin + path, { method, redirect: 'error', signal: AbortSignal.timeout(timeout) })
  assert.equal(response.status, 200, method + ' ' + path)
  return response.json()
}

async function editorPage(browser, route, errors) {
  const context = await browser.createBrowserContext()
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewport({ width: 1600, height: 1100 })
  await page.setRequestInterception(true)
  page.on('request', request => {
    const url = new URL(request.url())
    return url.origin === app.origin || ['data:', 'blob:'].includes(url.protocol)
      ? request.continue() : request.abort()
  })
  await page.goto(app.origin + route, { waitUntil: 'domcontentloaded', timeout })
  await page.waitForSelector('#page-design', { visible: true, timeout })
  return page
}

async function clickText(page, selector, text) {
  const button = await page.waitForFunction((query, label) =>
    [...document.querySelectorAll(query)].find(element => element.getClientRects().length &&
      element.textContent.trim() === label), { timeout }, selector, text)
  await button.asElement().evaluate(element => element.click())
}

async function saveFromMenu(page, label, onReceipt) {
  await clickText(page, '.top-left .el-dropdown-link', 'Tệp')
  const [reply] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === catalogPath &&
      response.request().method() === 'POST', { timeout }),
    clickText(page, '.el-dropdown-menu__item', label),
  ])
  assert.equal(reply.status(), 200, label)
  const receipt = await reply.json()
  onReceipt?.(receipt)
  return receipt
}

async function openFromCatalog(page, template) {
  const tile = await page.waitForFunction(name =>
    [...document.querySelectorAll('.custom-templates .tpl-tile')].find(card =>
      card.getClientRects().length && (card.title === name || card.title.startsWith(name + ' · '))),
  { timeout }, template.name)
  const [response] = await Promise.all([
    page.waitForResponse(reply => new URL(reply.url()).pathname === catalogPath + '/' + template.id &&
      reply.request().method() === 'GET', { timeout }),
    tile.asElement().evaluate(element => element.click()),
  ])
  assert.equal(response.status(), 200, 'Opening the card must load the template by ID')
  await page.waitForFunction(name => document.querySelector('.top-title input')?.value === name,
    { timeout }, template.name)
  const ids = template.data.layers.filter(layer => !layer.hidden).map(layer => layer.uuid)
  await page.waitForFunction(expected => expected.every(id =>
    document.querySelector('.design-canvas [data-uuid="' + CSS.escape(id) + '"]')), { timeout }, ids)
}

async function assertOpenedLayout(page, template) {
  await openFromCatalog(page, template)
  const layout = await page.evaluate(() => {
    const stores = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s
    const widgets = stores.get('widgetStore')
    return JSON.parse(JSON.stringify({ global: stores.get('canvasStore').dPage, layers: widgets.dWidgets }))
  })
  assert.equal(layout.global.width, template.data.global.width)
  assert.equal(layout.global.height, template.data.global.height)
  assert.deepEqual(layout.layers.map(layer => layer.uuid), template.data.layers.map(layer => layer.uuid))
  for (const saved of template.data.layers) {
    const opened = layout.layers.find(layer => layer.uuid === saved.uuid)
    for (const key of ['left', 'top', 'width', 'height', 'rotate', 'text', 'templateRole', 'templateBorderMm',
      'slot', 'linkedPhotoId', 'printGroup', 'printRole']) assert.deepEqual(opened[key], saved[key], saved.uuid + ' ' + key)
    const imageSource = saved.linkedPhotoId
      ? template.data.layers.find(layer => layer.uuid === saved.linkedPhotoId)
      : saved
    assert(opened.imgUrl === imageSource.imgUrl, 'Opened image source differs for ' + saved.uuid)
  }
}

// [TINIX] Compare the large real template with SQLite without sending its image data through DevTools.
async function checkTemplate82(browser, db, catalog, errors) {
  const id = 82
  const entry = catalog.list.find(template => template.id === id)
  assert(entry, 'The real catalog must contain template #82')
  const layers = db.prepare(`
    SELECT json_extract(layer.value, '$.uuid') AS uuid, json_extract(layer.value, '$.hidden') AS hidden
    FROM collage_templates AS template, json_each(template.data, '$.layers') AS layer
    WHERE template.id = ?
  `).all(id)
  assert.equal(layers.length, 53, 'Template #82 fixture must contain 53 layers')
  const expected = layers.map(layer => layer.uuid).sort()
  assert(expected.every(Boolean) && new Set(expected).size === 53, 'Template #82 needs 53 distinct layer IDs')
  const page = await editorPage(browser, '/home', errors)
  try {
    await openFromCatalog(page, { ...entry, data: { layers } })
    const rendered = await page.$$eval('.design-canvas [data-uuid]', elements =>
      elements.map(element => element.getAttribute('data-uuid')).sort())
    assert.deepEqual(rendered, expected, 'The editor canvas must contain exactly the 53 layers of template #82')
    return { status: 'PASS', id, canvasLayers: rendered.length }
  } finally {
    await page.browserContext().close()
  }
}

async function main() {
  const originalCatalog = await catalogRequest()
  const originalIds = originalCatalog.list.map(row => row.id)
  const db = new DB(process.env.TINIX_TEST_DB, { fileMustExist: true })
  const marker = 'QA vòng đời ' + randomUUID().slice(0, 8)
  const errors = []
  let browser, sourceId, templateId
  try {
    const seed = db.prepare('SELECT user_id, data FROM designs WHERE id=41').get()
    assert(seed, 'The copy must contain fixture design #41')
    const layout = JSON.parse(seed.data)[0]
    assert(layout.global.collage, 'Fixture #41 must be a collage')
    const subject = layout.layers.find(layer => layer.slot && layer.cutoutEdit)
    const photos = layout.layers.filter(layer => layer.slot && !layer.cutoutEdit).slice(0, 2)
    const text = layout.layers.find(layer => layer.type === 'w-text')
    assert(subject && photos.length === 2 && text, 'Fixture needs one subject, two photos and text')
    text.text = marker
    for (const [index, photo] of photos.entries()) {
      layout.layers.push({ ...structuredClone(photo), uuid: 'qa-linked-' + index, linkedPhotoId: photo.uuid,
        slot: false, left: 100 + index * 100, top: 100, width: 60, height: 60, printGroup: undefined })
    }
    const sourceData = JSON.stringify([layout])
    sourceId = Number(db.prepare(
      'INSERT INTO designs(user_id,template_id,title,data,cover,width,height) VALUES (?,0,?,?,\'\',?,?)'
    ).run(seed.user_id, marker, sourceData, layout.global.width, layout.global.height).lastInsertRowid)

    browser = await puppeteer.launch({ headless: true })
    const sample82 = process.env.TINIX_TEST_OPEN_SAMPLE_82 === '1'
      ? await checkTemplate82(browser, db, originalCatalog, errors) : undefined
    const sourcePage = await editorPage(browser, '/home?id=' + sourceId, errors)
    await sourcePage.waitForFunction((id, value) => document.getElementById(id)?.textContent.includes(value),
      { timeout }, text.uuid, marker)
    const first = await saveFromMenu(sourcePage, 'Lưu thành mẫu mới', receipt => { templateId = receipt.id })
    assert(Number.isSafeInteger(templateId) && !originalIds.includes(templateId))
    assert.equal(first.version, 1)
    await sourcePage.browserContext().close()

    const catalog = await catalogRequest()
    assert.deepEqual(catalog.list.map(row => row.id).sort((a, b) => a - b),
      [...originalIds, templateId].sort((a, b) => a - b))
    const entry = catalog.list.find(row => row.id === templateId)
    assert.equal(entry.name, first.name)
    assert.equal(entry.version, first.version)
    assert(!('data' in entry) && Array.isArray(entry.preview?.layers), 'Catalog must return preview and omit full design data')

    const saved = await catalogRequest(catalogPath + '/' + templateId)
    assert.equal(saved.id, templateId)
    assert.deepEqual(saved.data.layers.map(layer => layer.uuid), layout.layers.map(layer => layer.uuid))
    assert.equal(saved.data.layers.find(layer => layer.uuid === text.uuid).text, marker)
    for (const [original, role] of [[subject, 'subject'], ...photos.map(photo => [photo, 'photo'])]) {
      const stored = saved.data.layers.find(layer => layer.uuid === original.uuid)
      assert.equal(stored.templateRole, role)
      assert.equal(stored.slot, true)
      assert(stored.imgUrl.startsWith('data:image/svg+xml'), 'Uploaded photo must become a placeholder')
      assert.notEqual(stored.imgUrl, original.imgUrl)
      for (const key of ['left', 'top', 'width', 'height', 'printRole', 'printGroup']) assert.deepEqual(stored[key], original[key])
    }
    const savedSubject = saved.data.layers.find(layer => layer.uuid === subject.uuid)
    assert(!savedSubject.cutoutEdit && !savedSubject.cutoutBorderUrl, 'Template must omit original cutout assets')
    for (const [index, photo] of photos.entries()) {
      const linked = saved.data.layers.find(layer => layer.uuid === 'qa-linked-' + index)
      assert.equal(linked.linkedPhotoId, photo.uuid)
      assert.equal(linked.slot, false)
      assert(linked.imgUrl.startsWith('data:image/svg+xml'))
    }

    const editPage = await editorPage(browser, '/home', errors)
    await assertOpenedLayout(editPage, saved)
    await editPage.locator('.top-title input').fill(marker)
    const updated = await saveFromMenu(editPage, 'Lưu đè mẫu “' + saved.name + '”')
    assert.deepEqual(updated, { id: templateId, version: 2, name: marker })
    await editPage.browserContext().close()

    const second = await catalogRequest(catalogPath + '/' + templateId)
    assert.equal(second.version, 2)
    assert.equal(second.name, marker)
    assert.deepEqual(second.data.layers.map(layer => layer.uuid), saved.data.layers.map(layer => layer.uuid))
    const reopenedPage = await editorPage(browser, '/home', errors)
    await assertOpenedLayout(reopenedPage, second)
    assert.equal(db.prepare('SELECT data FROM designs WHERE id=?').pluck().get(sourceId), sourceData,
      'Saving and overwriting the template must leave the source design intact')
    assert.deepEqual(errors, [])
    console.log(JSON.stringify({ pass: true, catalogCount: originalIds.length, templateId, versions: [1, 2],
      reopened: 2, layers: second.data.layers.length, linkedPhotos: photos.length, sourceUnchanged: true, sample82 }))
  } finally {
    try {
      if (browser) await browser.close()
      if (templateId) {
        await catalogRequest(catalogPath + '/' + templateId, 'DELETE')
        const after = await catalogRequest()
        assert.deepEqual(after.list.map(row => row.id).sort((a, b) => a - b), originalIds.sort((a, b) => a - b))
      }
    } finally {
      if (sourceId) db.prepare('DELETE FROM designs WHERE id=?').run(sourceId)
      db.close()
    }
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
