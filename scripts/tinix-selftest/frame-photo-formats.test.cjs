// [TINIX] Exercise the F02 print report against a small Chromium export dialog fixture.
const assert = require('node:assert/strict')
const { after, before, test } = require('node:test')
const puppeteer = require('../../service/node_modules/puppeteer')
const { recordPrintDialog } = require('./frame-photo-live.cjs')

const bundleLabel = 'Bộ tờ in cắt dán'
const baseFormats = ['JPG', 'PNG', 'PSD']
let browser

before(async () => {
  browser = await puppeteer.launch({ headless: true })
})
after(async () => {
  if (browser) await browser.close()
})

async function withExportDialog(includeBundle, check) {
  const page = await browser.newPage()
  try {
    await page.setContent(`
      <button id="export">Xuất</button>
      <div class="formats" role="radiogroup" aria-busy="true" hidden>
        ${baseFormats.map(label => `<button role="radio"><b>${label}</b></button>`).join('')}
      </div>
      <button id="continue" hidden>Tiếp tục</button>
      <div class="print-preview-banner" hidden><button>Chế độ xem trước</button></div>
      <div class="print-bundle-dialog" hidden><button>Kiểm tra và tạo ảnh xem trước</button></div>
    `)
    await page.evaluate(({ bundleLabel, includeBundle }) => {
      const formats = document.querySelector('.formats')
      const next = document.querySelector('#continue')
      const printDialog = document.querySelector('.print-bundle-dialog')
      document.querySelector('#export').onclick = () => {
        formats.hidden = false
        // Simulate a partial list before the export formats are ready.
        setTimeout(() => {
          if (includeBundle) {
            const radio = document.createElement('button')
            radio.setAttribute('role', 'radio')
            const label = document.createElement('b')
            label.textContent = bundleLabel
            radio.append(label)
            radio.onclick = () => { next.hidden = false }
            formats.append(radio)
          }
          formats.setAttribute('aria-busy', 'false')
        }, 200)
      }
      next.onclick = () => {
        document.querySelector('.print-preview-banner').hidden = false
        printDialog.hidden = false
        document.body.dataset.printOpened = 'true'
      }
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape') printDialog.hidden = true
      })
    }, { bundleLabel, includeBundle })

    const result = await recordPrintDialog(page)
    const state = await page.evaluate(() => ({
      formatsReady: document.querySelector('.formats').getAttribute('aria-busy') === 'false',
      printOpened: document.body.dataset.printOpened === 'true',
      printClosed: document.querySelector('.print-bundle-dialog').hidden,
    }))
    assert.equal(state.formatsReady, true)
    assert(Number.isInteger(result.openDurationMs) && result.openDurationMs > 0)
    assert(result.durationMs >= result.openDurationMs)
    check(result, state)
  } finally {
    await page.close()
  }
}

test('F02: có Bộ tờ in cắt dán, chọn được và mở hộp thoại in', async () => {
  await withExportDialog(true, (result, state) => {
    assert.equal(result.status, 'DAT', result.error)
    assert.equal(Object.hasOwn(result, 'failedOperation'), false)
    assert.equal(state.printOpened, true)
    assert.equal(state.printClosed, true)
  })
})

test('F02: thiếu Bộ tờ in cắt dán, báo thiếu định dạng khi danh sách sẵn sàng', async () => {
  await withExportDialog(false, (result, state) => {
    assert.equal(result.status, 'LOI')
    assert.match(result.error, /thiếu “Bộ tờ in cắt dán”/)
    assert.deepEqual(result.failedOperation, {
      id: 'check-print-bundle-format',
      label: `Kiểm tra tùy chọn ${bundleLabel}`,
      timedOut: false,
      timeoutMs: null,
      code: 'PRINT_BUNDLE_FORMAT_MISSING',
      availableFormats: baseFormats,
    })
    assert.equal(state.printOpened, false)
  })
})
