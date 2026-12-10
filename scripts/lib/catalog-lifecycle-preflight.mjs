// [TINIX] Seed the isolated release service and run the browser catalog lifecycle.
import assert from 'node:assert/strict'
import { execFile, spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { promisify } from 'node:util'

function seedExample(db, cwd) {
  const imageUrl = '/static/user/catalog-preflight.svg'
  mkdirSync(path.join(cwd, 'static/user'), { recursive: true })
  writeFileSync(path.join(cwd, imageUrl.slice(1)),
    '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="120"><rect width="100" height="120" fill="#4f748a"/></svg>')
  const image = (id, left) => ({
    uuid: id, name: id, type: 'w-image', parent: '-1', left, top: 120, width: 160, height: 210,
    opacity: 1, zoom: 1, rotate: 0, transform: '', fit: 'cover', slot: true, imgUrl: imageUrl,
    record: { width: 160, height: 210, minWidth: 10, minHeight: 10, dir: 'all' },
  })
  const layout = {
    global: { uuid: '-1', type: 'page', name: 'QA collage', width: 640, height: 480, dpi: 300,
      left: 0, top: 0, opacity: 1, backgroundColor: '#ffffff', backgroundImage: '', collage: {}, record: {} },
    layers: [
      image('qa-photo-a', 20), image('qa-photo-b', 220),
      { ...image('qa-subject', 420), cutoutEdit: { mm: 2 }, printRole: 'raised' },
      { uuid: 'qa-title', name: 'QA title', type: 'w-text', parent: '-1', text: 'QA', left: 20, top: 40,
        width: 500, height: 50, opacity: 1, zoom: 1, rotate: 0, transform: '',
        fontFamily: 'Arial', fontClass: { id: 0, value: 'Arial', alias: 'Arial', url: '' }, fontSize: 24,
        lineHeight: 1.2, color: '#142b45', record: { width: 500, height: 50, dir: 'horizontal' } },
    ],
  }
  db.prepare('INSERT INTO designs(id,user_id,title,data,width,height) VALUES (41,0,?,?,?,?)')
    .run('QA collage seed', JSON.stringify([layout]), layout.global.width, layout.global.height)
  db.prepare("INSERT INTO collage_templates(name,category,version,data,updated_at,photo_slots) VALUES (?,'',1,?,?,3)")
    .run('QA existing collage', JSON.stringify(layout), new Date().toISOString())
}

function copyCatalog(sourcePath, target) {
  const source = new DatabaseSync(sourcePath, { readOnly: true })
  try {
    source.exec('BEGIN')
    target.exec('BEGIN')
    // Only the active catalog, group metadata and one source design are needed.
    const tables = [
      ['template_categories', 'id,name,type,sort,created_at,hidden', 'WHERE type=0'],
      ['collage_templates', 'id,name,category,version,data,updated_at,photo_slots,used_at', ''],
      ['collage_template_group_links', 'template_id,category_id', ''],
      ['designs', 'id,user_id,title,data,width,height', 'WHERE id=41'],
    ]
    for (const [table, fields, where] of tables) {
      const columns = fields.split(',')
      const insert = target.prepare(`INSERT INTO ${table} (${fields}) VALUES (${columns.map(() => '?').join(',')})`)
      for (const row of source.prepare(`SELECT ${fields} FROM ${table} ${where}`).iterate()) {
        insert.run(...columns.map(column => row[column]))
      }
    }
    assert(target.prepare('SELECT id FROM designs WHERE id=41').get(), 'Catalog snapshot must contain design #41')
    target.exec('COMMIT')
  } finally {
    source.close()
  }
}

export async function checkCatalogLifecycle({ node, release, cwd, origin, source, env }) {
  const dbPath = path.join(cwd, 'data/poster.db')
  const db = new DatabaseSync(dbPath)
  let count
  try {
    db.exec('PRAGMA busy_timeout=5000')
    if (source) copyCatalog(source, db)
    else seedExample(db, cwd)
    count = db.prepare('SELECT count(*) AS count FROM collage_templates').get().count
    assert(count > 0, 'Catalog fixture must contain collage templates')
  } finally {
    db.close()
  }

  const script = path.join(release, 'scripts/tinix-custom-template-e2e.cjs')
  // [TINIX] The archived large-template regression belongs to real-catalog runs.
  const run = promisify(execFile)(node, [script], {
    cwd, windowsHide: true, env: {
      ...env, TINIX_APP_URL: origin, TINIX_TEST_DB: dbPath, TINIX_TEST_OPEN_SAMPLE_82: source ? '1' : '0',
    },
  })
  let timedOut = false
  const deadline = setTimeout(() => {
    timedOut = true
    if (process.platform === 'win32' && run.child.pid) {
      spawnSync('taskkill.exe', ['/pid', String(run.child.pid), '/t', '/f'], { windowsHide: true, timeout: 5000 })
    }
    run.child.kill()
  }, 150000)
  try {
    const { stdout } = await run
    const result = JSON.parse(stdout)
    assert.equal(result.pass, true)
    assert.equal(result.catalogCount, count)
    assert.equal(result.reopened, 2)
    if (source) assert.equal(result.sample82?.status, 'PASS', 'Real-catalog preflight must pass the #82 canvas check')
    return { ...result, status: 'PASS', fixture: source ? 'catalog-copy' : 'synthetic' }
  } catch (error) {
    throw new Error('Catalog lifecycle failed: ' + (timedOut ? 'timed out' : error.stderr?.trim() || error.message), { cause: error })
  } finally {
    clearTimeout(deadline)
  }
}
