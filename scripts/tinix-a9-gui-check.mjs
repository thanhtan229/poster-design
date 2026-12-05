// [TINIX] Verify the locked A9 import and Chromium bundle against the served release.
import { classifyReleaseRequest } from './tinix-release-requests.mjs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, writeFile, mkdir, mkdtemp, readdir, copyFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

const require = createRequire(new URL('../service/package.json', import.meta.url))
const { values } = parseArgs({ options: {
 app: { type: 'string' }, release: { type: 'string' }, out: { type: 'string' },
 archive: { type: 'string' }, 'approved-draw': { type: 'string' }, 'review-lock': { type: 'string' },
 baseline: { type: 'string' }, db: { type: 'string' },
} })
for (const key of ['app', 'release', 'out', 'archive', 'approved-draw', 'review-lock', 'baseline', 'db']) {
 assert(values[key], 'Missing --' + key)
}
const target = new URL(values.app)
assert(target.protocol === 'http:' && target.hostname === '127.0.0.1' &&
  target.port && target.href === target.origin + '/', 'Expected a localhost app origin')
const app = target.origin
const buildDir = join(resolve(values.release), 'dist')
const archive = resolve(values.archive)
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const before = JSON.parse(await readFile(values.baseline, 'utf8'))
assert.equal(before.catalog81?.version, 1, 'Expected the locked catalog #81 version')
for (const hash of [before.catalog81.layoutSha256, before.catalog81.rowSha256,
 before.locks?.zip, before.locks?.draw, before.locks?.reviewLock]) {
 assert(/^[a-f0-9]{64}$/.test(hash), 'Baseline must include all locked SHA-256 values')
}
const outputDir = resolve(values.out)
await mkdir(outputDir, { recursive: true })
const out = await mkdtemp(join(outputDir, 'a9-gui-'))
const observed = { app, status: 'FAIL', writeAttempts: [], inMemoryWarmups: 0 }
async function verifyLocks() {
 const locks = {
  zip: sha(await readFile(archive)),
  draw: sha(await readFile(values['approved-draw'])),
  reviewLock: sha(await readFile(values['review-lock'])),
 }
 assert.deepEqual(locks, before.locks)
 return locks
}
const delay = ms => new Promise(resolve => setTimeout(resolve, ms))

function assertProtection() {
 const db = new (require('better-sqlite3'))(resolve(values.db), { readonly: true, fileMustExist: true })
 try {
  const item = db.prepare('SELECT * FROM collage_templates WHERE id = 81').get()
  const v = db.prepare('SELECT * FROM collage_template_versions WHERE template_id = 81 ORDER BY version DESC LIMIT 1').get()
  const snap = { version: v.version, layoutSha256: sha(v.data), rowSha256: sha(JSON.stringify(item)) }
  assert.deepEqual(snap, before.catalog81)
  observed.catalog81 = snap
 } finally { db.close() }
}

async function newPage(browser) {
 const page = await browser.newPage()
 await page.setViewport({ width: 1800, height: 1800, deviceScaleFactor: 1 })
 await page.setCacheEnabled(false)
 await page.setBypassServiceWorker(true)
 await page.evaluateOnNewDocument(() => { window.showSaveFilePicker = undefined; window.showOpenFilePicker = undefined })
 await page.setRequestInterception(true)
 page.on('request', req => {
  const kind = classifyReleaseRequest(app, { url: req.url(), method: req.method(), hasBody: req.hasPostData() })
  if (kind === 'outside') return req.abort()
  if (kind === 'warmup') observed.inMemoryWarmups++
  if (kind === 'write') {
   observed.writeAttempts.push(req.method() + ' ' + new URL(req.url()).pathname)
   return req.abort()
  }
  return req.continue()
 })
 return page
}
async function snapshot(page) {
 return page.evaluate(() => {
  const pinia = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia
  return JSON.parse(JSON.stringify(pinia._s.get('widgetStore').dLayouts))
 })
}
async function save(page) {
 const dir = await mkdtemp(join(out, 'save-'))
 const session = await page.createCDPSession()
 await session.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dir })
 await page.keyboard.down('Control'); await page.keyboard.press('s'); await page.keyboard.up('Control')
 for (let i=0; i<200; i++) {
  const file = (await readdir(dir)).find(name => name.endsWith('.tinix.zip'))
  if (file) {
   const dest = join(out,'A9-after-production-import.tinix.zip')
   await copyFile(join(dir,file), dest)
   return dest
  }
  await delay(200)
 }
 throw Error('Save download missing')
}
async function press(page, selector, caption) {
 await page.waitForFunction((s,t)=>[...document.querySelectorAll(s)].some(el=>el.offsetWidth&&el.textContent.trim()===t),{},selector,caption)
 await page.evaluate((s,t)=>[...document.querySelectorAll(s)].find(el=>el.offsetWidth&&el.textContent.trim()===t).click(),selector,caption)
}
async function reopen(browser, saved) {
 const page = await newPage(browser)
 await page.goto(app + '/home',{waitUntil:'domcontentloaded'})
 await page.evaluate(()=>{
  const click=HTMLInputElement.prototype.click
  HTMLInputElement.prototype.click=function(){
   if(this.type==='file'&&this.accept==='.zip'){
    this.id='a9-release-reopen'; this.hidden=true; document.body.append(this)
    HTMLInputElement.prototype.click=click;return
   }
   return click.call(this)
  }
 })
 await press(page,'.top-nav .operation-item','Tệp')
 await press(page,'.el-dropdown-menu__item','Mở dự án…')
 await (await page.waitForSelector('#a9-release-reopen')).uploadFile(saved)
 void page.waitForFunction(()=>[...document.querySelectorAll('.el-message-box button')].find(b=>b.textContent.includes('Bỏ thay đổi và tiếp tục')),{timeout:30000})
  .then(h=>h.asElement().evaluate(el=>el.click())).catch(()=>{})
 await page.waitForSelector('#CAPTION.w-text .edit-text',{timeout:50000})
 return snapshot(page)
}

const entryPath = /^\/assets\/index-[A-Za-z0-9_-]+\.js$/
const importerPath = /^\/assets\/material-v2-editor-[A-Za-z0-9_-]+\.js$/
function isAsset(response, pattern) {
 const url = new URL(response.url())
 return url.origin === app && !url.search && pattern.test(url.pathname) &&
  response.request().resourceType() === 'script'
}

async function servedHash(pathname) {
 const response = await fetch(app + pathname, {
  cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000),
 })
 assert.equal(response.status, 200, 'Server did not return ' + pathname)
 return sha(Buffer.from(await response.arrayBuffer()))
}

async function verifyModule(response, pattern, evidence) {
 assert(isAsset(response, pattern), 'Unexpected Chromium script response: ' + response.url())
 assert.equal(response.status(), 200, 'Chromium did not receive script bytes')
 evidence.url = response.url()
 evidence.fromCache = response.fromCache()
 evidence.fromServiceWorker = response.fromServiceWorker()
 assert(!evidence.fromCache && !evidence.fromServiceWorker, 'Chromium script must come from the server')
 const { pathname } = new URL(response.url())
 evidence.sha256 = sha(await response.buffer())
 evidence.servedSha256 = await servedHash(pathname)
 evidence.buildSha256 = sha(await readFile(join(buildDir, pathname.slice(1))))
 assert.equal(evidence.sha256, evidence.servedSha256, 'Chromium script differs from a fresh server response')
 assert.equal(evidence.sha256, evidence.buildSha256, 'Served script differs from the release file')
}

const puppeteer = require('puppeteer')
let browser
let job
try {
 observed.archiveSha256 = (await verifyLocks()).zip
 assertProtection()
 browser=await puppeteer.launch({headless:true,protocolTimeout:120000})
 observed.browser=await browser.version()
 const page=await newPage(browser)
 const indexFile = join(buildDir, 'index.html')
 const indexBuildSha256 = sha(await readFile(indexFile))
 const [entryResponse, indexResponse] = await Promise.all([
  page.waitForResponse(response => isAsset(response, entryPath)),
  page.goto(app + '/home', { waitUntil: 'domcontentloaded' }),
 ])
 assert.equal(indexResponse.url(), app + '/home')
 assert.equal(indexResponse.status(), 200)
 observed.indexSha256 = sha(await indexResponse.buffer())
 assert.equal(observed.indexSha256, indexBuildSha256, 'Chromium index differs from the release file')
 observed.entry = {}
 await verifyModule(entryResponse, entryPath, observed.entry)
 observed.entrySha256 = observed.entry.sha256
 const [bundle] = await Promise.all([
  page.waitForResponse(response => isAsset(response, importerPath), { timeout: 90000 }),
  (async () => {
   const [picker] = await Promise.all([
    page.waitForFileChooser(),
    page.locator('button::-p-text(Nhập vật liệu v2)').click(),
   ])
   await picker.accept([archive])
  })(),
 ])
 observed.bundle = {}
 await verifyModule(bundle, importerPath, observed.bundle)
 console.log('Verified Chromium importer: ' + observed.bundle.url)
 await page.waitForFunction(()=>document.querySelector('#CAPTION.w-text .edit-text')||document.querySelector('.el-message--error'),{timeout:95000})
 const errors=await page.$$eval('.el-message--error',list=>list.map(el=>el.textContent.trim()))
 assert.deepEqual(errors,[])
 await page.waitForSelector('#CAPTION.w-text .edit-text')
 const initial=await snapshot(page)
 const saved=await save(page)
 observed.savedDesignSha256=sha(await readFile(saved))
 const layout=(await reopen(browser,saved))[0]
 const dimensions=doc=>[doc.global.width, doc.global.height, doc.global.dpi]
 assert.deepEqual(dimensions(layout),[1800,1800,229])
 assert.equal(layout.layers.length,60)
 assert.deepEqual(layout.layers.map(w=>w.uuid),initial[0].layers.map(w=>w.uuid))
 assert.deepEqual(layout.layers.filter(w=>w.slot).map(w=>w.uuid),['F01','F02','F03','F04','SUBJECT'])
 assert.deepEqual(layout.layers.filter(w=>w.type==='w-text').map(w=>w.uuid),['TITLE','SUBTITLE','CAPTION','NAME','DATE'])
 assert.equal(layout.layers.filter(w=>w.printPreviewOnly).length,26)
 observed.layout={width:1800,height:1800,dpi:229,layerCount:60,photoSlots:4,subjectSlots:1,textWidgets:5,previewOnly:26}
 console.log('Direct GUI import and local Save/Reopen verified')
 const response=await fetch(app+'/api/tinix/collage-preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({layout})})
 assert(response.ok,await response.clone().text().then(t=>t.slice(0,250)))
 job=(await response.json()).id
 assert(job)
 const draw=await newPage(browser)
 let ready
 await draw.exposeFunction('loadFinishToInject',result=>{ ready=result })
 await draw.goto(app+'/draw?exportJob='+encodeURIComponent(job)+'&hq=1&relaxed=1',{waitUntil:'domcontentloaded'})
 for(let i=0;i<650&&ready===undefined;i++)await delay(100)
 assert.equal(ready,'done')
 observed.reopenedDrawSha256=sha(await draw.screenshot({path:join(out,'A9-production-reopened-draw.png'),clip:{x:0,y:0,width:1800,height:1800}}))
 assert.equal(observed.reopenedDrawSha256, before.locks.draw)
 assert.deepEqual(observed.writeAttempts,[])
 assert.equal(await servedHash('/home'), indexBuildSha256, 'Server changed the build during QA')
 assert.equal(sha(await readFile(indexFile)), indexBuildSha256, 'Release index changed during QA')
 assertProtection()
 observed.locks = await verifyLocks()
 observed.status='PASS'
 console.log('Draw SHA-256 after reopen',observed.reopenedDrawSha256)
} catch(e) {
 observed.error=e.message
 console.error(e)
 process.exitCode=1
} finally {
 if(job) await fetch(app+'/api/tinix/collage-print/'+encodeURIComponent(job),{method:'DELETE'}).catch(()=>{})
 if(browser) await browser.close()
 const report = join(out, 'production-qa.json')
 await writeFile(report, JSON.stringify(observed, null, 2) + '\n')
 console.log('A9 GUI report: ' + report)
}
