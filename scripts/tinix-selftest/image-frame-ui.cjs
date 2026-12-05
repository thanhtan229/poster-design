// [TINIX] Exercise the current double-click photo editor and frame-role controls.
const assert = require('node:assert/strict')

const mainId = 'frame-main'
const linkedId = 'frame-bg'
const overlay = '[data-photo-edit]'
const panel = '.frame-panel'
const role = panel + ' select[aria-label="Vai trò ảnh"]'
const zoomInput = panel + ' input[aria-label="Phóng ảnh trong khung"]'

async function exercise(page) {
  await page.setViewport({ width: 1500, height: 1150 })
  await page.evaluate(({ mainId, linkedId }) => {
    const store = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s
    store.get('userStore').tempEditing = true
    testCanvas.dZoom = 100
    const imgUrl = 'data:image/svg+xml,' + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="600"><rect width="1000" height="600" fill="#5289ab"/></svg>'
    )
    const main = testImage(mainId, 320, {
      name: 'Ảnh chính', top: 110, width: 240, height: 240, slot: true,
      fit: 'cover', cropX: 50, cropY: 50, transform: 'scale(1)', imgUrl,
    })
    testStore.setDWidgets([
      { ...main, uuid: linkedId, name: 'Nền liên kết', left: 0, top: 0, width: 230, height: 420,
        slot: false, linkedPhotoId: mainId },
      main,
    ])
    testCanvas.updateDPage()
  }, { mainId, linkedId })

  const read = id => page.evaluate(id => JSON.parse(JSON.stringify(testStore.dWidgets.find(w => w.uuid === id))), id)
  const geometry = ({ left, top, width, height, rotate }) => ({ left, top, width, height, rotate })
  const crop = ({ cropX, cropY, zoom, imgRotate }) => ({ cropX, cropY, zoom, imgRotate: imgRotate || 0 })
  const waitWidget = (id, properties) => page.waitForFunction((id, properties) => {
    const widget = testStore.dWidgets.find(item => item.uuid === id)
    return !!widget && Object.entries(properties).every(([key, value]) => widget[key] === value)
  }, {}, id, properties)
  const center = async selector => {
    const target = await page.waitForSelector(selector, { visible: true })
    const box = await target.boundingBox()
    assert(box, selector + ' must be visible')
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }
  async function drag(point, end) {
    await page.mouse.move(point.x, point.y)
    await page.mouse.down()
    await page.mouse.move(end.x, end.y, { steps: 12 })
    await page.mouse.up()
  }
  async function button(scope, label) {
    const match = await page.waitForFunction((scope, label) =>
      [...document.querySelectorAll(scope + ' button')].find(el => el.offsetWidth && el.textContent.trim() === label),
    {}, scope, label)
    try {
      await match.asElement().click()
    } finally {
      await match.dispose()
    }
  }
  async function enterPhotoEdit() {
    const point = await center('#' + mainId)
    await page.mouse.click(point.x, point.y, { count: 2 })
    await page.waitForSelector(overlay + ' .pe-image', { visible: true })
    await page.waitForFunction(id => testStore.dActiveElement.uuid === id, {}, mainId)
  }

  await page.waitForFunction(id => document.getElementById(id)?.querySelector('img')?.naturalWidth > 0, {}, mainId)
  const initial = await read(mainId)
  let point = await center('#' + mainId)
  await drag(point, { x: point.x + 24, y: point.y + 20 })
  await page.waitForFunction(id => testStore.dWidgets.find(w => w.uuid === id)?.left > 320, {}, mainId)
  const moved = await read(mainId)
  assert(moved.top > initial.top, 'Ordinary drag moves the frame vertically as well')
  assert.deepEqual(crop(moved), crop(initial), 'Moving the frame leaves its photo crop alone')
  assert.equal(await page.$(overlay), null)

  await enterPhotoEdit()
  assert.equal(await page.$$eval(overlay + ' .pe-handle', handles => handles.length), 4)
  point = await center('#' + mainId)
  await drag(point, { x: point.x + 28, y: point.y })
  const panned = await read(mainId)
  assert(panned.cropX < moved.cropX, 'Dragging right pans the photo to the right')
  assert.deepEqual(geometry(panned), geometry(moved), 'Panning leaves the frame still')

  const corner = await center(overlay + ' .pe-handle.ne')
  await drag(corner, { x: corner.x + 53, y: corner.y - 32 })
  const scaled = await read(mainId)
  assert(scaled.zoom > panned.zoom, 'Dragging an image corner increases the photo zoom')
  assert.deepEqual(geometry(scaled), geometry(moved), 'Zooming leaves the frame still')

  const pivot = await center('#' + mainId)
  const handle = await center(overlay + ' .pe-rotate')
  const radius = handle.y - pivot.y
  await drag(handle, { x: pivot.x - radius / 2, y: pivot.y + radius * Math.sqrt(3) / 2 })
  const rotated = await read(mainId)
  assert(Math.abs(rotated.imgRotate - 30) < 2, 'The rotate handle rotates the photo around the frame center')
  assert.deepEqual(geometry(rotated), geometry(moved), 'Rotating leaves the frame still')

  await button(panel, 'Căn giữa ảnh')
  await waitWidget(mainId, { cropX: 50, cropY: 50, zoom: rotated.zoom })
  await button(panel, 'Đặt lại cách căn')
  await waitWidget(mainId, { zoom: 1, cropX: 50, cropY: 50, imgRotate: 0 })
  await button(overlay, 'Vừa ảnh')
  await waitWidget(mainId, { fit: 'contain' })
  await button(overlay, 'Lấp đầy')
  await waitWidget(mainId, { fit: 'cover' })

  await button(overlay, 'Xong')
  await page.waitForSelector(overlay, { hidden: true })
  await enterPhotoEdit()
  await page.keyboard.press('Escape')
  await page.waitForSelector(overlay, { hidden: true })
  console.log('PASS double-click, frame drag, photo pan, scale, rotation, fit, reset and exit')

  await page.focus(zoomInput)
  const maxZoom = await page.$eval(zoomInput, input => Number(input.max))
  assert(maxZoom > 1, 'The zoom range must allow magnification')
  await page.keyboard.press('End')
  await waitWidget(mainId, { zoom: maxZoom })
  await page.keyboard.down('Control')
  await page.keyboard.press('z')
  await page.keyboard.up('Control')
  await waitWidget(mainId, { zoom: 1 })
  console.log('PASS keyboard zoom and undo while the zoom control is focused')

  // [TINIX] Undo can rebuild the selection before this separate role check.
  point = await center('#' + mainId)
  await page.mouse.click(point.x, point.y)
  await page.waitForSelector(role, { visible: true })
  await page.select(role, 'decoration')
  const warning = await page.waitForSelector(panel + ' [role="alert"]', { visible: true })
  assert.match(await warning.evaluate(el => el.textContent), /cấp ảnh/)
  assert.equal((await read(mainId)).slot, true)

  const linked = await center('#' + linkedId)
  await page.mouse.click(linked.x, linked.y)
  await page.waitForFunction(id => testStore.dActiveElement.uuid === id, {}, linkedId)
  await page.waitForFunction(selector => document.querySelector(selector)?.value === 'linked', {}, role)
  await page.select(role, 'decoration')
  await page.waitForFunction(id => !testStore.dWidgets.find(w => w.uuid === id)?.linkedPhotoId, {}, linkedId)
  assert.equal((await read(linkedId)).slot, false)
  await page.select(role, 'linked')
  const source = panel + ' select[aria-label="Khung ảnh liên kết"]'
  await page.waitForSelector(source, { visible: true })
  await page.select(source, mainId)
  await waitWidget(linkedId, { linkedPhotoId: mainId })
  assert.match(await page.$eval('[data-template-photo-status]', el => el.textContent), /1 khung nhận ảnh/)
  console.log('PASS roles, dependent source guard, linking and one-photo status')

  await page.evaluate(id => { testStore.dWidgets.find(w => w.uuid === id).linkedPhotoId = 'missing' }, linkedId)
  await page.waitForFunction(() => /bị thiếu/.test(document.querySelector('[data-template-photo-status]')?.textContent || ''))
  console.log('PASS missing source warning')
  await checkTransparentRim(page)
}

// [TINIX] Keep a reproducible F02 regression without depending on installed catalog data.
async function checkTransparentRim(page) {
  await page.evaluate(() => {
    const svg = markup => 'data:image/svg+xml,' + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240">' + markup + '</svg>'
    )
    const size = { left: 300, top: 110, width: 240, height: 240 }
    const group = testImage('rim-group', size.left, { ...size, type: 'w-group', isContainer: true, rotate: 12 })
    const photo = testImage('rim-photo', size.left, {
      ...size, parent: group.uuid, slot: true, fit: 'cover',
      mask: svg('<circle cx="120" cy="120" r="66" fill="white"/>'),
    })
    const paper = testImage('rim-paper', size.left, {
      ...size, parent: group.uuid, fit: 'fill',
      imgUrl: svg('<path fill="tan" fill-rule="evenodd" d="M0 0h240v240H0z M22 22h196v196H22z"/>'),
    })
    testStore.setDWidgets([group, photo, paper])
    testCanvas.updateDPage()
  })
  await page.waitForFunction(() => document.querySelector('#rim-paper img')?.naturalWidth === 240)
  const clickPoint = async (x, y, count) => {
    const point = await page.$eval('#rim-paper', (el, x, y) => {
      const b = el.getBoundingClientRect()
      const g = new DOMMatrix(getComputedStyle(el.parentElement).transform)
      const center = new DOMPoint(x - 120, y - 120)
      return { x: b.x + b.width / 2 + g.a * center.x + g.c * center.y, y: b.y + b.height / 2 + g.b * center.x + g.d * center.y }
    }, x, y)
    await page.mouse.click(point.x, point.y, { count, delay: 25 })
  }
  // Observe the event path to ensure this is a genuine hit through the rim.
  await page.evaluate(() => {
    document.addEventListener('dblclick', event => {
      window.testFrameDoubleClickTarget = event.target.closest('.layer[data-uuid]')?.dataset.uuid
    }, { capture: true, once: true })
  })
  await clickPoint(120, 120, 2)
  await page.waitForSelector(overlay, { visible: true })
  assert.equal(await page.evaluate(() => window.testFrameDoubleClickTarget), 'rim-paper')
  assert.equal(await page.evaluate(() => testStore.dActiveElement.uuid), 'rim-photo')
  await page.keyboard.press('Escape')
  await page.waitForSelector(overlay, { hidden: true })
  await page.waitForFunction(() => testStore.dActiveElement.uuid === 'rim-group')

  for (const [x, y] of [[120, 12], [49, 49]]) {
    await clickPoint(x, y, 2)
    // The positive path waits for mask decoding and deferred selection before entering.
    await assert.rejects(page.waitForSelector(overlay, { visible: true, timeout: 500 }), { name: 'TimeoutError' })
  }
  console.log('PASS rotated rim: opening selects photo; solid rim and points outside the mask do not open crop mode')
}

// [TINIX] The shared runner owns the browser, timing, artifacts and result status.
module.exports = async function ({ page }) {
  page.setDefaultTimeout(8000)
  await exercise(page)
}

if (require.main === module) require('./ui/run.cjs').main(['image-frame'])
