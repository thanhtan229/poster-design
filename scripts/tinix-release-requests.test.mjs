import assert from 'node:assert/strict'
import { test } from 'node:test'
import { classifyReleaseRequest } from './tinix-release-requests.mjs'

const origin = 'http://127.0.0.1:17207'
const warmup = origin + '/api/tinix/trim-renderer/warmup'
const request = (method, url, hasBody) => classifyReleaseRequest(origin, { method, url, hasBody })

test('read-only requests stay on the current app or use local browser resources', () => {
  assert.equal(request('GET', origin + '/home'), 'read')
  assert.equal(request('HEAD', origin + '/static/fonts/test.woff2'), 'read')
  assert.equal(request('GET', 'data:image/png;base64,AAAA'), 'read')
  assert.equal(request('GET', 'blob:' + origin + '/asset'), 'read')
  assert.equal(request('GET', 'http://127.0.0.1:7001/home'), 'outside')
})

test('only the exact bodyless same-origin POST is an in-memory warmup', () => {
  assert.equal(request('POST', warmup), 'warmup')
  assert.equal(request('POST', warmup, true), 'write')
  assert.equal(request('POST', warmup + '?value=1'), 'write')
  assert.equal(request('POST', warmup + '/'), 'write')
  assert.equal(request('PUT', warmup), 'write')
  assert.equal(request('POST', warmup.replace('17207', '7001')), 'outside')
})

test('persistent mutations stay blocked', () => {
  assert.equal(request('POST', origin + '/design/save'), 'write')
  assert.equal(request('POST', origin + '/api/tinix/collage-templates'), 'write')
  assert.equal(request('DELETE', origin + '/api/tinix/collage-templates/81'), 'write')
})
