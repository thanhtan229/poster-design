// [TINIX] Prepare individual Material v2 PNGs using the built Draw renderer.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { preview } from 'vite'

const repo = fileURLToPath(new URL('..', import.meta.url))
const require = createRequire(new URL('../service/package.json', import.meta.url))
const puppeteer = require('puppeteer')
const sharp = require('sharp')
const pngUrl = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/
const sha = bytes => createHash('sha256').update(bytes).digest('hex')

function embeddedPng(url, label) {
  const data = typeof url === 'string' && pngUrl.exec(url)
  assert(data, `${label}: expected an embedded PNG`)
  return Buffer.from(data[1], 'base64')
}

function boxFor(layer, page) {
  const { left: x, top: y, width, height } = layer
  assert([x, y, width, height].every(Number.isSafeInteger) && x >= 0 && y >= 0 &&
    width > 0 && height > 0 && x < page.width && y < page.height, `${layer.uuid}: invalid image box`)
  return { x, y, width: Math.min(width, page.width - x), height: Math.min(height, page.height - y) }
}

async function needsSample(bytes, layer, box) {
  const image = await sharp(bytes).metadata()
  assert.equal(image.format, 'png')
  return image.width !== layer.width || image.height !== layer.height ||
    box.width !== layer.width || box.height !== layer.height
}

function checkImage(layer, byId) {
  const id = layer.uuid
  assert(!layer.cutoutBorderUrl && !layer.linkedPhotoId && !layer.origin && !layer.isNinePatch &&
    !layer.flip && !layer.radius && !layer.imgRotate && !Object.values(layer.effects ?? {}).some(Boolean) &&
    (layer.opacity ?? 1) === 1 && ['', 'scale(1)'].includes((layer.transform ?? '').trim()) &&
    ['cover', 'fill'].includes(layer.fit),
  `${id}: this sampler requires an independent static image with fill or cover`)
  const seen = new Set([id])
  for (let parentId = layer.parent; parentId && parentId !== '-1';) {
    const parent = byId.get(parentId)
    assert(parent?.type === 'w-group' && !seen.has(parentId) && !parent.rotate && !parent.transform &&
      !parent.hidden && (parent.opacity ?? 1) === 1 && (parent.zoom ?? 1) === 1,
    `${id}: unsupported ancestor ${parentId}`)
    seen.add(parentId)
    parentId = parent.parent
  }
}

async function capture(browser, origin, global, image, box) {
  const page = await browser.newPage()
  try {
    await page.setViewport({ width: global.width, height: global.height, deviceScaleFactor: 1 })
    let finish
    const finished = new Promise(resolve => { finish = resolve })
    await page.exposeFunction('loadFinishToInject', finish)
    await page.setRequestInterception(true)
    const endpoint = origin + '/api/tinix/collage-print/individual-layer/data'
    const data = JSON.stringify([{ global, layers: [image] }])
    page.on('request', request => {
      const url = request.url()
      if (url === endpoint) return request.respond({ contentType: 'application/json', body: JSON.stringify({ data }) })
      if (/^https?:/.test(url) && !url.startsWith(origin + '/')) return request.abort()
      return request.continue()
    })
    await page.goto(origin + '/draw?exportJob=individual-layer&trimAlpha=1&hq=1', { waitUntil: 'domcontentloaded' })
    const element = await page.waitForSelector('#page-design-canvas .target', { timeout: 15000 })
    await element.evaluate(el => el.decode())
    const drawn = await page.waitForFunction((width, height) => {
      const el = document.querySelector('#page-design-canvas')
      const r = el?.getBoundingClientRect()
      return r && r.x === 0 && r.y === 0 && r.width === width && r.height === height
    }, { timeout: 15000 }, global.width, global.height)
    await drawn.dispose()
    let timer
    try {
      const result = await Promise.race([finished, new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${image.uuid}: Draw timed out`)), 20000)
      })])
      assert.equal(result, 'done', JSON.stringify(result))
    } finally {
      clearTimeout(timer)
    }
    return Buffer.from(await page.screenshot({ clip: box, omitBackground: true }))
  } finally {
    await page.close()
  }
}

const [designFile, outDir] = process.argv.slice(2)
assert(designFile && outDir && process.argv.length === 4,
  'Usage: node scripts/tinix-sample-draw-layers.mjs <design.json> <new-output-directory>')
const source = await readFile(resolve(designFile))
const design = JSON.parse(source)
assert.equal(design.format, 'tinix-design')
assert.equal(design.version, 2)
assert.equal(design.layouts.length, 1, 'Expected one design page')
const { global, layers } = design.layouts[0]
const byId = new Map(layers.map(layer => [layer.uuid, layer]))
assert.equal(byId.size, layers.length, 'Expected unique layer IDs')
assert([global.width, global.height].every(n => Number.isSafeInteger(n) && n >= 1 && n <= 2048))
const matte = { ...global, backgroundColor: 'transparent', backgroundImage: '', backgroundGradient: '' }
const dist = join(repo, 'dist')
const frontend = sha(await readFile(join(dist, 'index.html')))
const out = resolve(outDir)
await mkdir(out)
const server = await preview({ configFile: false, root: repo, build: { outDir: dist },
  preview: { host: '127.0.0.1', port: 0, strictPort: true } })
const origin = 'http://127.0.0.1:' + server.httpServer.address().port
let browser
try {
  browser = await puppeteer.launch({ headless: true })
  const receipt = { sourceSha256: sha(source), frontendSha256: frontend, browser: await browser.version(), layers: {} }
  for (const layer of layers.filter(layer => layer.type === 'w-image' && !layer.hidden)) {
    const id = layer.uuid
    assert(/^[A-Za-z0-9][A-Za-z0-9_-]{0,74}$/.test(id) && !Object.hasOwn(receipt.layers, id), 'Invalid or duplicate image ID')
    checkImage(layer, byId)
    const box = boxFor(layer, matte)
    const raw = embeddedPng(layer.imgUrl, id)
    const image = { ...layer, parent: '-1', mask: '' }
    const sampled = await needsSample(raw, layer, box)
    const asset = sampled ? await capture(browser, origin, matte, image, box) : raw
    await writeFile(join(out, id + '.png'), asset, { flag: 'wx' })
    const record = { box, assetSha256: sha(asset), sampled }
    if (layer.mask) {
      const rawMask = embeddedPng(layer.mask, id + ' mask')
      const maskImage = { ...image, imgUrl: layer.mask, fit: 'fill', transform: '', imgRotate: 0, effects: {}, opacity: 1, radius: 0 }
      const maskSampled = await needsSample(rawMask, layer, box)
      const mask = maskSampled ? await capture(browser, origin, matte, maskImage, box) : rawMask
      await writeFile(join(out, id + '-mask.png'), mask, { flag: 'wx' })
      Object.assign(record, { maskSha256: sha(mask), maskSampled })
    }
    receipt.layers[id] = record
  }
  await writeFile(join(out, 'sampling.json'), JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx' })
} finally {
  try { await browser?.close() } finally { await server.close() }
}
