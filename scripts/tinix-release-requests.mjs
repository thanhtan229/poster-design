/** Classify requests made by the release QA browser. */
export function classifyReleaseRequest(origin, { url, method, hasBody = false }) {
  const target = new URL(url)
  const read = method === 'GET' || method === 'HEAD'
  if (target.origin !== origin) {
    return read && ['blob:', 'data:'].includes(target.protocol) ? 'read' : 'outside'
  }
  if (read) return 'read'
  if (method === 'POST' && !hasBody &&
      target.href === origin + '/api/tinix/trim-renderer/warmup') return 'warmup'
  return 'write'
}
