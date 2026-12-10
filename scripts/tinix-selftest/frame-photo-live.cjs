// [TINIX] Read-only browser smoke check for F02 and its companion print dialog.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { parseArgs } = require('node:util')
const { randomUUID } = require('node:crypto')
const { performance } = require('node:perf_hooks')
const puppeteer = require('../../service/node_modules/puppeteer')
const { findAlphaPoint } = require('./frame-photo-probe.cjs')
const { ids, hash, readCatalogHashes } = require('./frame-photo-catalog.cjs')
const { writeAtomic } = require('../lib/write-atomic.cjs')
const { checkMaterialV2 } = require('./material-v2-import-live.cjs') // [TINIX]

const root = path.resolve(__dirname, '../..')
const live = 'http://127.0.0.1:7001'

async function read(app, route, type) {
  const response = await fetch(app + route, { signal: AbortSignal.timeout(10000), redirect: 'error' })
  assert(response.ok, route + ': HTTP ' + response.status)
  return response[type]()
}

async function checkPhoto(page, opening) {
  await page.waitForFunction(() => ['F02-photo', 'F02-rim'].every(id => {
    const img = document.querySelector('.design-canvas [data-uuid="' + id + '"] img.target')
    return img?.complete && img.naturalWidth
  }))
  const point = await findAlphaPoint(page, 'F02-rim', 'open')
  assert(point && point.a === 0 && point.m === 255 && point.stack[0] === 'F02-rim', 'Khong tim thay diem nhap qua vien F02')
  await opening(async () => {
    await page.mouse.click(point.x, point.y, { count: 2, delay: 25 })
    await page.waitForSelector('[data-photo-edit]', { timeout: 5000, visible: true })
  })
  const active = await page.evaluate(() =>
    document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('widgetStore').dActiveElement?.uuid)
  assert.equal(active, 'F02-photo', 'Khung anh dang chinh khong phai F02-photo')
  return { active, point }
}

async function checkPrintDialog(page, opening, operation) {
  const dialog = '.print-bundle-dialog'
  const bundleLabel = 'Bộ tờ in cắt dán'
  const formats = '.formats[role="radiogroup"]'
  const readyFormats = formats + ':not([aria-busy="true"]):has(> [role="radio"])'
  const click = (id, label, selector) => operation(id, label, timeout =>
    page.locator(selector).setTimeout(timeout).click(), 5000)
  const waitFor = (id, label, selector, state = { visible: true }) => operation(id, label, timeout =>
    page.waitForSelector(selector, { ...state, timeout }), 5000)
  await opening(async () => {
    await click('click-export', 'Bấm Xuất', 'button::-p-text(Xuất)')
    // [TINIX] ExportDialog computes and renders the whole list together with its radio group.
    const availableFormats = await operation('wait-export-formats', 'Chờ danh sách định dạng xuất', async timeout => {
      const list = await page.waitForSelector(readyFormats, { visible: true, timeout })
      try {
        return await list.$$eval('[role="radio"] b', labels => labels.map(label => label.textContent.trim()))
      } finally {
        await list.dispose()
      }
    }, 5000)
    await operation('check-print-bundle-format', `Kiểm tra tùy chọn ${bundleLabel}`, () => {
      if (availableFormats.includes(bundleLabel)) return
      throw Object.assign(new Error(`Danh sách định dạng xuất thiếu “${bundleLabel}”. Các định dạng hiện có: ${availableFormats.join(', ')}.`), {
        code: 'PRINT_BUNDLE_FORMAT_MISSING',
        availableFormats,
      })
    })
    await click('select-print-bundle-format', `Chọn ${bundleLabel}`, `${readyFormats} [role="radio"]::-p-text(${bundleLabel})`)
    await click('click-continue', 'Bấm Tiếp tục', 'button::-p-text(Tiếp tục)')
    await waitFor('wait-print-dialog', 'Chờ hộp thoại in xuất hiện', dialog)
  })
  // Check both the canvas workflow and the legacy print dialog.
  if (await page.$('.print-preview-banner button')) {
    await waitFor('wait-preview-button', 'Chờ nút Kiểm tra và tạo ảnh xem trước', dialog + ' button::-p-text(Kiểm tra và tạo ảnh xem trước)')
    await operation('check-no-legacy-options', 'Kiểm tra tùy chọn lớp trong luồng xem trước', async () => {
      assert.equal(await page.$(dialog + ' .print-layer-options'), null)
    })
  } else {
    const layerOptions = dialog + ' .print-layer-options summary'
    await waitFor('wait-layer-options', 'Chờ mục tùy chọn lớp in', layerOptions)
    await operation('expand-layer-options', 'Mở mục tùy chọn lớp in', () => page.click(layerOptions))
    await waitFor('wait-layer-checkboxes', 'Chờ ô chọn lớp in', dialog + ' .print-layer-list input[type="checkbox"]')
  }
  await operation('dismiss-print-dialog', 'Nhấn Escape để đóng hộp thoại in', () => page.keyboard.press('Escape'))
  await waitFor('wait-print-dialog-hidden', 'Chờ hộp thoại in đóng', dialog, { hidden: true })
}

// Report check time separately from time spent waiting for the UI to open.
const elapsedMs = start => Math.round(performance.now() - start)

async function recordCheck(run) {
  const started = performance.now()
  let openDurationMs = null
  let failedOperation
  async function opening(open) {
    const openingStarted = performance.now()
    try {
      await open()
    } finally {
      openDurationMs = elapsedMs(openingStarted)
    }
  }
  async function operation(id, label, action, timeoutMs = null) {
    try {
      return await action(timeoutMs)
    } catch (error) {
      failedOperation = { id, label, timedOut: error instanceof puppeteer.TimeoutError, timeoutMs }
      if (error.code === 'PRINT_BUNDLE_FORMAT_MISSING') {
        Object.assign(failedOperation, { code: error.code, availableFormats: error.availableFormats })
      }
      throw error
    }
  }
  let result
  try {
    result = { status: 'DAT', ...await run(opening, operation) }
  } catch (error) {
    result = { status: 'LOI', error: error.message }
    if (failedOperation) result.failedOperation = failedOperation
  }
  return { ...result, durationMs: elapsedMs(started), openDurationMs }
}

function skippedCheck(error) {
  return { status: 'BO_QUA', durationMs: null, openDurationMs: null, error }
}

function recordPrintDialog(page) {
  return recordCheck(async (opening, operation) => {
    // Leave crop mode before checking the export UI, even if the photo check failed.
    await operation('leave-photo-editor', 'Nhấn Escape để thoát chỉnh ảnh', () => page.keyboard.press('Escape'))
    await checkPrintDialog(page, opening, operation)
  })
}

async function check(browser, app, row) {
  const context = await browser.createBrowserContext()
  try {
    const page = await context.newPage()
    page.setDefaultTimeout(15000)
    await page.setViewport({ width: 1600, height: 1200 })
    const blockedWrites = []
    await page.setRequestInterception(true)
    page.on('request', request => {
      const url = new URL(request.url())
      if (['data:', 'blob:'].includes(url.protocol)) return request.continue()
      if (url.origin !== app) return request.abort()
      if (request.method() === 'GET' && url.pathname === '/api/tinix/collage-templates') {
        return request.respond({ contentType: 'application/json', body: JSON.stringify({ list: [row] }) })
      }
      // Previewing the template normally sends a write to used_at.
      if (request.method() === 'POST' && url.pathname === '/api/tinix/template-used') {
        return request.respond({ contentType: 'application/json', body: '{"ok":true}' })
      }
      if (['GET', 'HEAD'].includes(request.method()) &&
          !/^\/api\/tinix\/(collage-print|collage-orders|approved-prints)(\/|$)/.test(url.pathname)) return request.continue()
      blockedWrites.push(request.method() + ' ' + url.pathname)
      return request.abort()
    })
    await page.goto(app + '/home', { waitUntil: 'networkidle2', timeout: 20000 })
    await page.waitForSelector('#page-design', { visible: true })
    await page.locator('.tpl-tile .collage-preview').click()
    await page.waitForSelector('.design-canvas [data-uuid="F02-photo"]', { visible: true })
    const photo = await recordCheck(opening => checkPhoto(page, opening))
    const printDialog = await recordPrintDialog(page)
    return { photo, printDialog, blockedWrites }
  } finally {
    await context.close()
  }
}

async function checkRelease({ app, db, out, build, materialV2 = false }) {
  fs.mkdirSync(out, { recursive: true })
  const started = performance.now()
  const report = { startedAt: new Date().toISOString(), url: app, status: 'LOI', templates: [] }
  let before
  let browser
  const failure = []
  try {
    before = readCatalogHashes(db)
    report.buildSha256 = hash(Buffer.from(await read(app, '/home', 'arrayBuffer')))
    if (build) assert.equal(report.buildSha256, build, 'Bản frontend đang phục vụ khác bản được yêu cầu kiểm')
    browser = await puppeteer.launch({ headless: true, timeout: 20000 })
    for (const id of ids) {
      try {
        const row = await read(app, '/api/tinix/collage-templates/' + id, 'json')
        assert.equal(row.id, id)
        const snapshot = before.find(item => item.id === id)
        assert.equal(hash(JSON.stringify(row.data)), snapshot.dataSha256, 'Nội dung mẫu trên cổng 7001 khác catalog đang kiểm')
        const { photo, printDialog, blockedWrites } = await check(browser, app, { ...row, groups: [] })
        const checks = { photo, printDialog }
        const failedChecks = Object.entries(checks).filter(([, result]) => result.status !== 'DAT')
        report.templates.push({ id, version: row.version, status: failedChecks.length || blockedWrites.length ? 'LOI' : 'DAT', ...checks, blockedWrites })
        for (const [name, result] of Object.entries(checks)) {
          console.log(`[F02] #${id} ${name} ${result.status} (${result.durationMs} ms, mở: ${result.openDurationMs ?? '—'} ms)`)
          if (result.status === 'LOI') {
            const location = result.failedOperation ? ` (${result.failedOperation.label})` : ''
            failure.push(`#${id} ${name}${location}: ${result.error}`)
          }
        }
        if (blockedWrites.length) failure.push(`#${id}: Đã chặn yêu cầu ghi hoặc xuất in (${blockedWrites.join(', ')})`)
      } catch (error) {
        report.templates.push({ id, status: 'LOI', error: error.message, photo: skippedCheck(error.message), printDialog: skippedCheck(error.message) })
        failure.push('#' + id + ': ' + error.message)
      }
    }
    if (build || materialV2) {
      report.materialV2 = await checkMaterialV2({
        browser, app, db, required: materialV2,
        fixture: path.join(root, '.runtime/frame-photo-fixtures/locked-material.zip'),
      })
      const { status, importDurationMs, error, reason } = report.materialV2
      console.log('[Material v2]', status, importDurationMs === null ? (error || reason || '') : importDurationMs + ' ms')
      if (status === 'LOI') failure.push('Nhập Material v2: ' + error)
    }
    assert.equal(hash(Buffer.from(await read(app, '/home', 'arrayBuffer'))), report.buildSha256, 'Bản frontend đã thay đổi trong khi kiểm tra')
  } catch (error) {
    failure.push(error.message)
  } finally {
    if (browser) await browser.close().catch(error => failure.push(error.message))
    if (before) {
      try {
        const after = readCatalogHashes(db)
        report.catalog = { before, after, unchanged: JSON.stringify(after) === JSON.stringify(before) }
        assert.deepEqual(after, before, 'Catalog #74/#75 đã thay đổi trong lúc kiểm tra')
      } catch (error) {
        failure.push(error.message)
      }
    }
    report.status = failure.length ? 'LOI' : 'DAT'
    const setupError = failure[0] || 'Không chạy được kiểm tra mẫu'
    for (const id of ids) {
      if (!report.templates.some(template => template.id === id)) {
        report.templates.push({ id, status: 'LOI', error: setupError, photo: skippedCheck(setupError), printDialog: skippedCheck(setupError) })
      }
    }
    report.errors = failure
    report.durationMs = elapsedMs(started)
    const file = path.join(out, 'latest.json')
    const json = JSON.stringify(report, null, 2) + '\n'
    if (report.materialV2) {
      const history = path.join(out, 'material-v2-history')
      fs.mkdirSync(history, { recursive: true })
      writeAtomic(path.join(history, Date.now() + '-' + randomUUID() + '.json'), json)
    }
    writeAtomic(file, json)
    if (report.status === 'LOI') console.error('[F02] LỖI', failure.join(' | '), file)
    else console.log('[F02] ĐẠT #74/#75, catalog nguyên vẹn. ' + file)
  }
  return report
}

async function main() {
  const { values } = parseArgs({ options: {
    app: { type: 'string', default: live },
    db: { type: 'string', default: path.join(root, 'service/data/poster.db') },
    out: { type: 'string' },
    build: { type: 'string' },
    'material-v2': { type: 'boolean' },
  } })
  const out = values.out || path.join(root, values.build ? '.runtime/frame-photo-7001-auto' : '.runtime/frame-photo')
  const report = await checkRelease({
    app: new URL(values.app).origin, db: path.resolve(values.db), out: path.resolve(out),
    build: values.build, materialV2: values['material-v2'],
  })
  if (report.status === 'LOI') process.exitCode = 1
}

module.exports = { checkRelease, recordPrintDialog }
if (require.main === module) {
  main().catch(error => {
    console.error('[F02] LỖI', error.message)
    process.exitCode = 1
  })
}
