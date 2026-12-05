// [TINIX] Import the SHA-locked local release fixture without writing to the service.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { performance } = require('node:perf_hooks')
const Database = require('../../service/node_modules/better-sqlite3')
const { hash } = require('./frame-photo-catalog.cjs')

const fixtureSha256 = '07564ff1a487e9a9d04186c8464e23f8610b132f2abdb8cf56fefabe4ccd31ec'
const photoSha256 = 'a608c8206cd7c1d24a5f0e35c5d838f65ee52debebf375d6770e82befdcca25c'
const maskSha256 = '06ff34216ea1f8989b176f2117eb8fda5f1117270164cbe14974da665476d9b9'
const tables = ['templates', 'collage_templates', 'collage_template_versions', 'template_categories',
  'template_group_links', 'collage_template_group_links', 'materials', 'asset_categories', 'designs']

function catalogSnapshot(file) {
  const db = new Database(file, { readonly: true, fileMustExist: true })
  try {
    return db.transaction(() => Object.fromEntries(tables.map(table => {
      const rows = []
      for (const row of db.prepare('SELECT * FROM ' + table).iterate()) rows.push(hash(JSON.stringify(row)))
      return [table, { count: rows.length, sha256: hash(rows.sort().join('')) }]
    })))()
  } finally {
    db.close()
  }
}

async function checkMaterialV2({ browser, app, db, fixture, required }) {
  const started = performance.now()
  const report = {
    status: 'LOI', fixtureSha256, importDurationMs: null, catalogUnchanged: null, writeAttempts: [],
  }
  let before
  let context
  try {
    if (!required && !fs.existsSync(fixture)) {
      report.status = 'BO_QUA'
      report.reason = 'Chưa có fixture locked-material.zip ở thư mục QA local'
      return report
    }
    assert.equal(hash(fs.readFileSync(fixture)), fixtureSha256, 'ZIP QA khác SHA-256 đã xác thực')
    before = catalogSnapshot(db)
    context = await browser.createBrowserContext()
    const page = await context.newPage()
    await page.setViewport({ width: 1600, height: 1200 })
    await page.setRequestInterception(true)
    page.on('request', request => {
      const url = new URL(request.url())
      if (['data:', 'blob:'].includes(url.protocol)) return request.continue()
      if (url.origin !== app) return request.abort()
      if (['GET', 'HEAD'].includes(request.method())) return request.continue()
      report.writeAttempts.push(request.method() + ' ' + url.pathname)
      return request.abort()
    })
    await page.goto(app + '/home', { waitUntil: 'domcontentloaded', timeout: 30000 })
    await page.waitForSelector('#page-design-canvas', { visible: true })
    const [picker] = await Promise.all([
      page.waitForFileChooser({ timeout: 10000 }),
      page.locator('button::-p-text(Nhập vật liệu v2)').setTimeout(10000).click(),
    ])
    const importStarted = performance.now()
    await picker.accept([fixture])
    await page.waitForFunction(() => [...document.querySelectorAll('.el-message')].some(
      el => el.textContent.includes('Đã nhập vật liệu TinixPoster v2') || el.classList.contains('el-message--error'),
    ), { timeout: 45000 })
    const messages = await page.$$eval('.el-message', els => els.map(el => el.textContent.trim()))
    assert(messages.some(text => text.includes('Đã nhập vật liệu TinixPoster v2')), messages.join(' | '))
    await page.waitForFunction(() => {
      const images = [...document.querySelectorAll('#page-design-canvas .layer img.target')]
      return images.length === 41 && images.every(image => image.complete && image.naturalWidth > 0)
    }, { timeout: 20000 })
    report.importDurationMs = Math.round(performance.now() - importStarted)
    const { photoSource, maskSource, ...canvas } = await page.evaluate(() => {
      const stores = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s
      const { width, height, dpi } = stores.get('canvasStore').dPage
      const layers = stores.get('widgetStore').dWidgets
      const photo = layers.find(layer => layer.uuid === 'F02-photo')
      return {
        width, height, dpi, layers: layers.length,
        renderedImages: document.querySelectorAll('#page-design-canvas .layer img.target').length,
        frames: layers.filter(layer => layer.slot && layer.templateRole === 'photo').length,
        typography: layers.filter(layer => layer.materialInkSource).length,
        photoParent: photo?.parent, photoSource: photo?.imgUrl, maskSource: photo?.mask,
      }
    })
    assert.deepEqual(canvas, {
      width: 1800, height: 1800, dpi: 254,
      layers: 52, renderedImages: 41, frames: 4, typography: 7, photoParent: 'F02',
    })
    for (const [url, expected] of [[photoSource, photoSha256], [maskSource, maskSha256]]) {
      assert(url?.startsWith('data:image/png;base64,'), 'Thiếu ảnh hoặc mask F02 từ ZIP')
      assert.equal(hash(Buffer.from(url.split(',')[1], 'base64')), expected)
    }
    report.canvas = canvas
    report.status = 'DAT'
  } catch (error) {
    report.error = error.message
  } finally {
    try {
      if (context) await context.close()
      if (before) report.catalogUnchanged = JSON.stringify(catalogSnapshot(db)) === JSON.stringify(before)
    } catch (error) {
      report.status = 'LOI'
      report.error ||= error.message
    }
    if (report.catalogUnchanged === false || report.writeAttempts.length) {
      report.status = 'LOI'
      report.error ||= 'Phát hiện yêu cầu ghi hoặc thay đổi catalog trong lúc kiểm nhập ZIP'
    }
    report.durationMs = Math.round(performance.now() - started)
  }
  return report
}

module.exports = { checkMaterialV2 }
