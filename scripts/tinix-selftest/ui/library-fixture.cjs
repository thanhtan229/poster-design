const path = require('node:path')

const service = path.resolve(__dirname, '../../../service')
require(path.join(service, 'node_modules/ts-node')).register({
  project: path.join(service, 'tsconfig.json'),
  transpileOnly: true,
})
const express = require(path.join(service, 'node_modules/express'))
const { initDB, getDB } = require(path.join(service, 'src/db'))
const api = require(path.join(service, 'src/control/api')).default
const design = require(path.join(service, 'src/service/design')).default

function svg(width, height, markup) {
  return 'data:image/svg+xml,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${markup}</svg>`
  )
}

function asset(title, type, width, height, markup) {
  const url = svg(width, height, markup)
  return { title, url, thumb: url, type, width, height }
}

initDB()
const db = getDB()
const stickers = Array.from({ length: 40 }, (_, i) =>
  asset(`Sticker kiểm thử ${i + 1}`, 'png', 60, 60, `<title>${i + 1}</title><rect width="60" height="60" fill="orange"/>`)
)
stickers.push(asset('Cụm hoa vàng lớn', 'png', 60, 60, '<circle cx="30" cy="30" r="24" fill="gold"/>'))
const masks = [
  asset('Mask trắng dạng vòm', 'mask', 64, 96, '<path fill="white" d="M0 96V32a32 32 0 0 1 64 0v64Z"/>'),
  asset('Mask trắng oval', 'mask', 96, 64, '<ellipse fill="white" cx="48" cy="32" rx="48" ry="32"/>'),
  asset('Mask trắng mép xé', 'mask', 96, 64, '<path fill="white" d="m0 4 17-4 20 3 23-3 22 3 14-2-3 18 3 21-2 24-20-3-16 3-21-3-21 3-16-4 2-19-2-19Z"/>'),
]
const insertMaterials = db.prepare('INSERT OR REPLACE INTO materials (cate, list) VALUES (?, ?)')
insertMaterials.run('png', JSON.stringify(stickers))
insertMaterials.run('mask', JSON.stringify(masks))

const record = { width: 0, height: 0, minWidth: 0, minHeight: 0, dir: 'none' }
const paper = svg(240, 100, '<rect width="240" height="100" rx="12" fill="wheat"/>')
const title = 'Bảng giấy chữ live'
const common = { left: 0, top: 0, width: 240, height: 100, zoom: 1, opacity: 1, rotate: 0, transform: '', record }
const layers = [
  { ...common, uuid: 'paper', type: 'w-image', name: 'Nền giấy', parent: 'group', imgUrl: paper },
  { ...common, uuid: 'text', type: 'w-text', name: 'Chữ live', parent: 'group', left: 24, top: 28, width: 192,
    height: 34, text: 'Bếp nhà bà', fontSize: 24, lineHeight: 1.3, color: '#222', fontClass: { value: 'Arial' } },
  { ...common, uuid: 'group', type: 'w-group', name: title, parent: '-1', isContainer: true },
]
db.prepare('INSERT INTO template_categories (name, type) VALUES (?, 1)').run('Scrapbook')
db.prepare('INSERT INTO templates (title, type, cate, cover, width, height, data) VALUES (?, 1, ?, ?, 240, 100, ?)')
  .run(title, 'Scrapbook', paper, JSON.stringify(layers))

// Exercise the same handlers and SQLite queries as the editor with synthetic catalog rows.
const app = express()
app.get(api.GET_ASSET_CATEGORIES, design.getAssetCategories)
app.get(api.GET_MATERIAL, design.getMaterial)
app.get(api.GET_TEMPLATE_CATEGORIES, design.getTemplateCategories)
app.get(api.GET_TEMPLATE_LIST, design.getTemplates)
app.get(api.GET_TEMPLATE, design.getDetail)
const server = app.listen(0, '127.0.0.1', () => process.send(server.address().port))
process.on('disconnect', () => server.close(() => db.close()))
