const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const puppeteer = require('../../service/node_modules/puppeteer')

function compileModule(name, moduleKind = ts.ModuleKind.ESNext) {
  const source = fs.readFileSync(path.join(__dirname, '../../src/utils/tinix', name + '.ts'), 'utf8')
  return ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: moduleKind } }).outputText
}

async function verifyFillFallback(preset) {
  const calls = []
  const subjectFrame = { left: 0, top: 0, width: 100, height: 140 }
  // [TINIX] The old 0.7 mm allowance is independent of the 1 mm test preset.
  const subject = { uuid: 'subject', type: 'w-image', templateRole: 'subject', templateBorderMm: 0.7, subjectFrame }
  if (preset) subject.subjectBorder = preset
  const photo = { uuid: 'f01', type: 'w-image', templateRole: 'photo', imgUrl: 'f01.png' }
  const store = { dWidgets: [subject, photo], dActiveElement: { ...subject }, updateDWidgets: () => calls.push('history') }
  const notice = Object.assign(() => ({ close() {} }), {
    warning: () => calls.push('warning'),
    success() {},
    error() {},
  })
  const source = new Blob(['original'])
  const output = new Blob(['cutout'], { type: 'image/png' })
  const canvas = { dPage: { dpi: 254 }, dCurrentPage: 0 }
  const styles = {}
  new Function('exports', compileModule('sticker-style', ts.ModuleKind.CommonJS))(styles)
  const modules = {
    'element-plus': { ElMessage: notice },
    '@/languages': { default: { global: { t: key => key } } },
    '@/api': { default: { material: { upload: async ({ file }) => {
      assert.equal(file.type, 'image/png')
      assert.equal(await file.text(), 'cutout')
      return { url: 'subject-output.png' }
    } } } },
    '@/store': {
      useCanvasStore: () => canvas,
      useWidgetStore: () => store,
      useHistoryStore: () => ({ changeHistory: ({ inversePatches }) => {
        assert.deepEqual(inversePatches[0].path, [0, 'layers', 0, 'imgUrl'])
        calls.push('undo')
      } }),
    },
    '@/common/hooks/history': { flushHistory() {} },
    '@/utils/widgets/diffLayouts': { historyPatches: (before, after) => ({
      patches: [{ op: 'add', path: ['imgUrl'], value: after.imgUrl }],
      inversePatches: [{ op: 'remove', path: ['imgUrl'], value: before.imgUrl }],
    }) },
    './cutout-engine': {
      getCutoutEngine: () => 'birefnet',
      birefnetCutout: async () => { calls.push('BiRefNet'); throw new Error('offline') },
    },
    '@/components/business/image-cutout/ImageCutout/helper/useCutout': {
      cutoutImage: async file => {
        assert.equal(file.type, 'image/jpeg')
        calls.push('U2-Net')
        return output
      },
    },
    './sticker-style': styles,
    './sticker-apply': { applyStickerBorder: async (layer, border, dpi) => {
      assert.notEqual(layer, subject)
      assert.deepEqual(layer.subjectBorder, preset)
      assert.equal(layer.imgUrl, 'subject-output.png')
      assert.deepEqual([border, dpi], [preset || { style: 'solid', color: '#ffffff', mm: 0.7 }, 254])
      calls.push('border')
    } },
    './subject-alpha': { prepareSubjectImage: async (input, segment) => {
      assert.equal(input, source)
      const blob = await segment(new File([input], 'subject.jpg', { type: 'image/jpeg' }))
      return { blob, w: 40, h: 80 }
    } },
  }
  const exports = {}
  const fill = new Function('exports', 'require', 'fetch', compileModule('subject-fill', ts.ModuleKind.CommonJS))
  fill(exports, name => modules[name], async url => {
    assert.equal(url, 'original.jpg')
    return { ok: true, blob: async () => source }
  })
  assert.equal(await exports.fillSubjectFrame('subject', { url: 'web.jpg', hq: 'original.jpg' }), true)
  const borderCalls = preset?.style === 'none' ? [] : ['border']
  assert.deepEqual(calls, ['BiRefNet', 'warning', 'U2-Net', ...borderCalls, 'history', 'undo'])
  assert.equal(subject.imgUrl, 'subject-output.png')
  assert.deepEqual(subject.subjectFrame, subjectFrame)
  assert.equal(subject.fit, 'fill')
  assert.deepEqual(subject.subjectBorder, preset)
  assert.equal(subject.top + subject.height, 129)
  assert.deepEqual(store.dActiveElement, subject)
  assert.equal(photo.imgUrl, 'f01.png')
  return calls
}

async function main() {
  const fallback = await verifyFillFallback()
  await verifyFillFallback({ style: 'cotton', color: '#eadcc3', mm: 1 })
  await verifyFillFallback({ style: 'none', color: '#ffffff', mm: 0 })
  const dependency = 'data:text/javascript;base64,' + Buffer.from(compileModule('cutout-workspace')).toString('base64')
  const code = compileModule('subject-alpha').replace("'./cutout-workspace'", JSON.stringify(dependency))
  const moduleUrl = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64')
  const browser = await puppeteer.launch({ headless: true,
    ...(process.env.TINIX_TEST_CHROME && { executablePath: process.env.TINIX_TEST_CHROME }) })
  try {
    const page = await browser.newPage()
    const result = await page.evaluate(async url => {
      const { prepareSubjectImage } = await import(url)
      const alpha = [
        0, 0, 0, 0, 0,
        0, 1, 255, 7, 0,
        0, 255, 0, 255, 0,
        0, 50, 128, 254, 0,
        0, 0, 0, 0, 0,
      ]
      const make = async (values, type) => {
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = 5
        const ctx = canvas.getContext('2d')
        const data = ctx.createImageData(5, 5)
        values.forEach((value, i) => data.data.set([160,80,100,value],i*4))
        ctx.putImageData(data,0,0)
        return new Promise(resolve => canvas.toBlob(resolve,type))
      }
      const source = await make(alpha,'image/png')
      const opaque = await make(alpha.map(() => 255),'image/png')
      const jpeg = await make(alpha.map(() => 255),'image/jpeg')
      const calls = []
      const segment = async file => { calls.push([file.name,file.type]); return source }
      const received = await prepareSubjectImage(new Blob([source],{type:'image/jpeg'}),segment)
      await prepareSubjectImage(source,segment)
      const directCalls = calls.length
      const bmp = await createImageBitmap(received.blob)
      const canvas = document.createElement('canvas')
      canvas.width = bmp.width
      canvas.height = bmp.height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(bmp,0,0)
      bmp.close()
      const actual = [...ctx.getImageData(0,0,3,3).data].filter((_,i)=>i%4===3)
      await prepareSubjectImage(opaque,segment)
      await prepareSubjectImage(new Blob([jpeg],{type:'image/png'}),segment)
      const empty = await prepareSubjectImage(await make(alpha.map(() => 0),'image/png'),segment)
      return {directCalls,calls,empty,actual,w:received.w,h:received.h}
    },moduleUrl)
    assert.equal(result.directCalls,0)
    assert.deepEqual(result.calls,[['subject.png','image/png'],['subject.jpg','image/jpeg']])
    assert.equal(result.empty,null)
    assert.deepEqual([result.w,result.h],[3,3])
    const expected = [1,255,7,255,0,255,50,128,254]
    assert.deepEqual(result.actual,expected)
    const fixturePath = process.env.TINIX_TEST_SUBJECT_PNG
    const realFixture = fixturePath ? await verifyRealAlpha(page, moduleUrl, fixturePath) : undefined
    console.log(JSON.stringify({status:'PASS',alphaCompared:expected.length,alphaDifferent:0,...result,fallback,realFixture}))
  } finally {
    await browser.close()
  }
}

async function verifyRealAlpha(page, moduleUrl, fixturePath) {
  const sharp = require('../../service/node_modules/sharp')
  const input = fs.readFileSync(fixturePath)
  const result = await page.evaluate(async (url, png) => {
    const { prepareSubjectImage } = await import(url)
    const source = await fetch('data:image/png;base64,' + png).then(response => response.blob())
    const cropped = await prepareSubjectImage(source, () => { throw new Error('Unexpected segmenter call') })
    return await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result).split(',')[1])
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(cropped.blob)
    })
  }, moduleUrl, input.toString('base64'))
  const readAlpha = blob => sharp(blob).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true })
  const source = await readAlpha(input)
  const output = await readAlpha(Buffer.from(result, 'base64'))
  const { width, height } = source.info
  let left = width, right = -1, top = height, bottom = -1
  source.data.forEach((alpha, index) => {
    if (!alpha) return
    const x = index % width
    const y = Math.floor(index / width)
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
  })
  const cropWidth = right - left + 1
  const cropHeight = bottom - top + 1
  assert.deepEqual([output.info.width, output.info.height], [cropWidth, cropHeight])
  for (let y = 0; y < cropHeight; y++) {
    const inputStart = (top + y) * width + left
    const outStart = y * cropWidth
    assert.ok(source.data.subarray(inputStart, inputStart + cropWidth).equals(output.data.subarray(outStart, outStart + cropWidth)))
  }
  return { sourceSize: [width, height], crop: [left, top, cropWidth, cropHeight],
    alphaCompared: cropWidth * cropHeight, alphaDifferent: 0, segmenterCalls: 0 }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
