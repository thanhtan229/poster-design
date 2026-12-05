const path = require('node:path')
const os = require('node:os')
const fs = require('node:fs')
const { fork } = require('node:child_process')
const { once } = require('node:events')
const sharp = require('../../../service/node_modules/sharp')

const library = '#widget-panel .asset-library'
const results = library + ' .asset-library__results'
const cards = results + ' .asset-card__select'
const searchInput = library + ' form input'
const targetTitle = 'Cụm hoa vàng lớn'

async function withCatalog(page, check) {
  const temporaryRoot = fs.realpathSync(os.tmpdir())
  const fixtureDir = fs.mkdtempSync(path.join(temporaryRoot, 'tinix-ui-assets-'))
  const child = fork(path.join(__dirname, 'library-fixture.cjs'), { cwd: fixtureDir, stdio: ['ignore', 'ignore', 'inherit', 'ipc'] })
  const exited = once(child, 'exit')
  const readyTimeout = AbortSignal.timeout(15000)
  const forward = async request => {
    const url = new URL(request.url())
    const material = url.pathname === '/design/material' ||
      (url.pathname === '/design/asset/categories' && url.searchParams.get('type') === 'materials')
    const component = ['/design/list', '/design/temp', '/design/template/categories'].includes(url.pathname) &&
      url.searchParams.get('type') === '1'
    if (request.method() !== 'GET' || (!material && !component)) return request.continue()
    try {
      const response = await fetch(`http://127.0.0.1:${port}${url.pathname}${url.search}`)
      await request.respond({
        status: response.status,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: await response.text(),
      })
    } catch {
      if (!request.isInterceptResolutionHandled()) await request.abort()
    }
  }
  let port
  try {
    port = await Promise.race([
      once(child, 'message', { signal: readyTimeout }).then(([value]) => value),
      exited.then(([code]) => { throw new Error(`Catalog fixture exited before startup (${code})`) }),
    ])
    await page.setRequestInterception(true)
    page.on('request', forward)
    await check()
  } finally {
    page.off('request', forward)
    try {
      if (!page.isClosed()) await page.setRequestInterception(false)
    } finally {
      if (child.connected) child.disconnect()
      await exited
      if (path.dirname(fs.realpathSync(fixtureDir)) === temporaryRoot) {
        fs.rmSync(fixtureDir, { recursive: true, force: true })
      }
    }
  }
}

async function clickText(page, selector, text) {
  const match = await page.waitForFunction((selector, text) =>
    [...document.querySelectorAll(selector)].find(el => el.offsetWidth && el.textContent.trim() === text), {}, selector, text)
  try {
    await match.asElement().click()
  } finally {
    await match.dispose()
  }
}

async function openCategory(page, tab, category) {
  await clickText(page, '#widget-panel .classify-item p', tab)
  await clickText(page, library + ' .types__header > span:first-child', category)
}

async function replaceQuery(page, value) {
  const input = await page.waitForSelector(searchInput, { visible: true })
  await input.focus()
  await page.keyboard.down('Control')
  await page.keyboard.press('a')
  await page.keyboard.up('Control')
  await page.keyboard.press('Backspace')
  await page.keyboard.type(value)
}

const titles = page => page.$$eval(cards, elements => elements.map(item => item.title))

function waitForMaterialPage(page, cate, number, search) {
  return page.waitForResponse(response => {
    const { pathname, searchParams } = new URL(response.url())
    return pathname === '/design/material' && searchParams.get('cate') === cate &&
      searchParams.get('page') === String(number) && searchParams.get('search') === search
  })
}

module.exports = {
  'search-pagination': ({ page, assert }) => withCatalog(page, async () => {
    const [firstPage] = await Promise.all([
      waitForMaterialPage(page, 'png', 1, ''),
      openCategory(page, 'Chất liệu', 'Sticker, loại hình ảnh'),
    ])
    const { list, total } = (await firstPage.json()).result
    assert.equal(list.length, 20)
    assert.equal(total, 41)
    assert(!list.some(item => item.title === targetTitle), 'Fixture must put the target beyond the first page')
    await page.waitForFunction(selector => document.querySelectorAll(selector).length === 20, {}, cards)

    await page.$eval(results, el => { el.scrollTop = el.scrollHeight })
    await page.waitForFunction(selector => document.querySelectorAll(selector).length >= 40, {}, cards)

    for (const [input, query, submit] of [
      ['  Cụm hoa  vàng lớn  ', 'Cụm hoa vàng lớn', () => page.keyboard.press('Enter')],
      ['CUM HOA vang lon', 'CUM HOA vang lon', () => page.click(library + ' button[aria-label="Tìm kiếm"]')],
    ]) {
      await replaceQuery(page, input)
      const [filtered] = await Promise.all([waitForMaterialPage(page, 'png', 1, query), submit()])
      assert.equal((await filtered.json()).result.total, 1, 'Server must filter before paging')
      await page.waitForSelector(`${cards}[title="${targetTitle}"]`, { visible: true })
      assert.deepEqual(await titles(page), [targetTitle])
      assert.equal(await page.$eval(results, el => el.scrollTop), 0)
    }

    await replaceQuery(page, 'Không có sticker này')
    await page.keyboard.press('Enter')
    const empty = await page.waitForSelector(results + ' [role="status"] button', { visible: true })
    assert.match(await empty.evaluate(el => el.parentElement.textContent), /Không tìm thấy/)
    assert.deepEqual(await titles(page), [])
    await Promise.all([waitForMaterialPage(page, 'png', 1, ''), empty.click()])
    await page.waitForFunction(selector => document.querySelectorAll(selector).length === 20, {}, cards)
    assert.equal(await page.$eval(searchInput, input => input.value), '')
    assert.equal((await titles(page))[0], list[0].title)
  }),

  'white-mask-thumbnail': ({ page, assert }) => withCatalog(page, async () => {
    await openCategory(page, 'Chất liệu', 'Khung chứa Mask, mặt nạ hình')
    for (const name of ['Mask trắng dạng vòm', 'Mask trắng oval', 'Mask trắng mép xé']) {
      const selector = `${cards}[title="${name}"] .asset-card__thumb`
      const thumbnail = await page.waitForSelector(selector, { visible: true })
      await page.waitForFunction(sel => document.querySelector(sel + ' img')?.naturalWidth > 0, {}, selector)
      const fit = await thumbnail.$eval('img', el => getComputedStyle(el).objectFit)
      assert.equal(fit, 'contain', name)
      const inset = await thumbnail.evaluate(el => parseFloat(getComputedStyle(el).paddingLeft))
      assert(inset >= 6, `${name}: thumbnail needs room around the outline`)
      const { data, info } = await sharp(Buffer.from(await thumbnail.screenshot())).removeAlpha().raw().toBuffer({ resolveWithObject: true })
      const pixel = (x, y) => Array.from(data.subarray((y * info.width + x) * 3, (y * info.width + x) * 3 + 3))
      const white = pixel(Math.floor(info.width / 2), Math.floor(info.height / 2))
      const surround = pixel(4, Math.floor(info.height / 2))
      assert(white.every(channel => channel > 245), `${name}: white mask must render`)
      assert(surround.every(channel => channel < 160), `${name}: surrounding background must contrast with the white mask`)
    }
  }),

  'live-text-edit': ({ page, assert }) => withCatalog(page, async () => {
    await openCategory(page, 'Chữ', 'Scrapbook')
    const card = await page.waitForSelector(`${cards}[title="Bảng giấy chữ live"]`, { visible: true })
    assert.equal(await card.$eval('.asset-card__status', el => el.textContent.trim()), 'Sửa được nội dung')
    await card.click()
    const edit = '#page-design-canvas .w-group .w-text .edit-text'
    const text = await page.waitForSelector(edit, { visible: true })
    assert.equal(await text.evaluate(el => el.textContent), 'Bếp nhà bà')
    assert.equal(await page.$$eval('#page-design-canvas .w-group .w-image', layers => layers.length), 1)
    await page.click('#style-panel .style-tab .tab:nth-child(2)')
    await clickText(page, '.widget-list li[data-type="w-text"] .widget-name', 'Bếp nhà bà')
    await page.waitForFunction(el => {
      const rect = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
    }, {}, text)
    await text.click({ count: 2 })
    await page.waitForFunction(el => el.isContentEditable && el === document.activeElement, {}, text)
    await page.keyboard.down('Control')
    await page.keyboard.press('a')
    await page.keyboard.up('Control')
    await page.keyboard.type('Bếp mới')
    await page.click('#style-panel .style-tab .tab:first-child')
    await page.waitForFunction(() => testStore.dWidgets.some(layer => layer.type === 'w-text' && layer.text === 'Bếp mới'))
    assert.equal(await page.$eval(edit, el => el.textContent), 'Bếp mới')
    assert.equal(await page.$$eval('#page-design-canvas .w-group .w-image', layers => layers.length), 1)
  }),
}
