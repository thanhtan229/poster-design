// [TINIX] Exercise the actual editor save module with an isolated catalog transport.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const { ref, shallowRef } = require('vue')

function loadModule(file, modules, fetch) {
  const source = fs.readFileSync(path.join(__dirname, '../../src/utils/tinix', file), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  })
  const exports = {}
  new Function('exports', 'require', 'fetch', 'window', 'localStorage', outputText)(
    exports, id => modules[id], fetch, new EventTarget(), { setItem() {} },
  )
  return exports
}

async function main() {
  const calls = []
  let releaseSave
  let fail = false
  const canvas = { dPage: { width: 100, height: 100 } }
  const widgets = shallowRef({ dWidgets: [], dLayouts: [] })
  const i18n = { default: { global: { t: key => key } } }
  const sanitize = loadModule('template-sanitize.ts', { '@/languages': i18n })
  const save = loadModule('template-save.ts', {
    vue: { ref },
    '@/languages': i18n,
    '@/config': { default: { SCREEN_URL: '' } },
    '@/api/admin': { saveTemplate: async body => { calls.push({ kind: 'normal', body }); return { id: 120 } } },
    '@/store': { useCanvasStore: () => canvas, useWidgetStore: () => widgets.value },
    '@/common/methods/notification': { default() {} },
    './template-sanitize': sanitize,
  }, async (url, init) => {
    if (url.endsWith('/template-used')) return { ok: true }
    assert.equal(url, '/api/tinix/collage-templates')
    const body = JSON.parse(init.body)
    calls.push({ kind: 'collage', body })
    if (releaseSave) await new Promise(resolve => { releaseSave = resolve })
    if (fail) throw new Error('network failure')
    return { ok: true, json: async () => ({ id: 71, version: 1, name: 'Mẫu 71' }) }
  })
  const open = (page, layers = []) => {
    canvas.dPage = page
    widgets.value = { dWidgets: layers, dLayouts: [{ global: page, layers }] }
  }
  const normal = { width: 100, height: 100 }
  const previousNormal = { kind: 'normal', id: 9, name: 'Previous normal template' }
  const original = { ...normal, materialArchiveCollage: true, materialSession: { id: 'qa' } }
  const layers = [
    ...Array.from({ length: 6 }, (_, i) => ({ type: 'w-image', templateRole: 'photo', slot: true,
      imgUrl: '/static/photos/qa-' + i + '.png', width: 10, height: 10 })),
    { type: 'w-image', templateRole: 'subject', slot: true, imgUrl: '/static/cutouts/qa.png',
      origin: { original: '/static/photos/qa-subject.png' }, cutoutEdit: {}, width: 10, height: 10 },
    { type: 'w-image', imgUrl: 'data:image/png;base64,decoration', left: 21, top: 22 },
  ]

  open(normal)
  const normalResult = await save.saveAsNewTemplate()
  assert.equal(normalResult.kind, 'normal')

  save.setTemplateSource(previousNormal)
  open(original, layers)
  releaseSave = true
  const pending = save.saveAsNewTemplate()
  assert.equal(save.savingNewTemplate.value, true)
  assert.equal(await save.saveAsNewTemplate(), false)
  assert.equal(calls.length, 2)
  releaseSave()
  assert.deepEqual(await pending, { kind: 'collage', id: 71, version: 1, name: 'Mẫu 71' })
  releaseSave = undefined
  const layout = calls[1].body.layout
  assert.equal(calls[1].body.id, undefined)
  assert.equal(layout.global.materialSession, undefined)
  assert.deepEqual(layout.layers.slice(0, 7).map(layer => layer.templateRole), [...Array(6).fill('photo'), 'subject'])
  assert.ok(layout.layers.slice(0, 7).every(layer => layer.slot && layer.imgUrl.startsWith('data:image/svg+xml')))
  assert.equal(layout.layers[6].origin, undefined)
  assert.deepEqual(layout.layers[7], layers[7])
  assert.equal(layers[0].imgUrl, '/static/photos/qa-0.png')

  save.setTemplateSource(previousNormal)
  await save.overwriteTemplate('Renamed normal')
  assert.equal(calls.at(-1).body.id, 9)
  assert.equal(JSON.parse(calls.at(-1).body.data)[0].global.materialArchiveCollage, undefined)

  save.setTemplateSource(null)
  open(normal) // Undo/reset/opening an ordinary design restores a page without ZIP provenance.
  assert.equal((await save.saveAsNewTemplate()).kind, 'normal')
  save.setTemplateSource({ kind: 'collage', id: 20, name: 'Older collage', version: 3 })
  await save.overwriteTemplate('Older collage')
  assert.equal(calls.at(-1).body.id, 20)
  assert.equal(calls.at(-1).body.version, 3)
  assert.equal((await save.saveAsNewTemplate()).kind, 'collage')
  assert.equal(calls.at(-1).body.id, undefined)

  save.setTemplateSource(null)
  open(JSON.parse(JSON.stringify(original)), layers) // Simulate draft recovery/reload.
  fail = true
  assert.equal(await save.saveAsNewTemplate(), false)
  assert.equal(save.savingNewTemplate.value, false)
  fail = false
  assert.equal((await save.saveAsNewTemplate()).kind, 'collage')
  console.log('PASS: ZIP provenance, existing normal/collage templates, save guard, failure recovery and sanitization')
}

main().catch(error => { console.error(error); process.exitCode = 1 })
