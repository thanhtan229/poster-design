// [TINIX] Run one automatic QA subprocess per frontend index served by the local app.
import { spawn, ChildProcess } from 'child_process'
import { createHash } from 'crypto'
import fs from 'fs'
import path from 'path'

export function watchFramePhotoBuild(index: string, qaArgs: string[] = []) {
  const root = path.resolve(process.cwd(), '..')
  const script = path.join(root, 'scripts', 'tinix-selftest', 'frame-photo-live.cjs')
  let attemptedBuild: string | undefined
  let active: ChildProcess | undefined
  let timer: ReturnType<typeof setTimeout>
  let stopped = false

  function queue() {
    if (stopped) return
    clearTimeout(timer)
    timer = setTimeout(check, 650)
    timer.unref()
  }

  function check() {
    if (stopped || active) return
    let build: string
    try {
      build = createHash('sha256').update(fs.readFileSync(index)).digest('hex')
    } catch (_) {
      return // Vite can briefly remove index.html during a rebuild.
    }
    if (build === attemptedBuild) return
    attemptedBuild = build
    active = spawn(process.execPath, [script, '--build', build, ...qaArgs], {
      cwd: root, stdio: 'inherit', windowsHide: true,
    })
    active.once('close', () => {
      active = undefined
      queue()
    })
    active.once('error', error => console.error('[Tinix QA] ' + error.message))
  }

  fs.watchFile(index, { persistent: false, interval: 1000 }, queue)
  queue()
  return () => {
    stopped = true
    clearTimeout(timer)
    fs.unwatchFile(index, queue)
    if (active) active.kill()
  }
}
