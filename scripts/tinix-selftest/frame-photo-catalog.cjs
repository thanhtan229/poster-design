// [TINIX] Snapshot exact catalog rows without issuing writes.
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const Database = require('../../service/node_modules/better-sqlite3')

const ids = [74, 75]
const hash = data => createHash('sha256').update(data).digest('hex')

function readCatalog(db) {
  return db.transaction(() => {
    const rows = db.prepare('SELECT * FROM collage_templates WHERE id IN (74, 75) ORDER BY id').all()
    assert.deepEqual(rows.map(row => row.id), ids, 'Catalog must contain #74 and #75')
    const versions = db.prepare('SELECT * FROM collage_template_versions WHERE template_id = ? ORDER BY version')
    const groups = db.prepare('SELECT category_id FROM collage_template_group_links WHERE template_id = ? ORDER BY category_id').pluck()
    return rows.map(row => ({ ...row, groups: groups.all(row.id), versions: versions.all(row.id) }))
  })()
}

function catalogHashes(rows) {
  return rows.map(({ data, versions, ...row }) => ({
    ...row, dataSha256: hash(data),
    versions: versions.map(({ data, ...version }) => ({ ...version, dataSha256: hash(data) })),
  }))
}

function readCatalogHashes(file) {
  const db = new Database(file, { readonly: true, fileMustExist: true })
  try { return catalogHashes(readCatalog(db)) } finally { db.close() }
}

module.exports = { ids, hash, readCatalog, catalogHashes, readCatalogHashes }
