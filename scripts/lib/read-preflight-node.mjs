import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

export function readPreflightNode(receiptPath) {
  const receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf8').replace(/^\uFEFF/, ''))
  const { executable, version } = receipt.node ?? {}
  if (receipt.status !== 'PASS' || typeof executable !== 'string' || !path.isAbsolute(executable) || typeof version !== 'string') {
    throw new Error('A9 cần báo cáo preflight PASS có đường dẫn Node tuyệt đối: ' + receiptPath)
  }
  const node = fs.realpathSync(executable)
  const probe = spawnSync(node, ['--version'], { encoding: 'utf8', windowsHide: true, timeout: 5000, env: {} })
  if (probe.error) throw probe.error
  if (probe.status !== 0 || probe.stdout.trim() !== version) {
    throw new Error('Node đã thay đổi kể từ preflight. Hãy chạy lại preflight: ' + node)
  }
  return node
}
