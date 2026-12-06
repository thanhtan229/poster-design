import assert from 'node:assert/strict'
import test from 'node:test'
import { evaluateMaterialV2Typography } from './lib/material-v2-font-preflight.mjs'

test('Bản 05 and both inclusive owner thresholds pass', () => {
  for (const [title, tag] of [[11747, 3831], [12500, 4100]]) {
    const report = evaluateMaterialV2Typography({ D01: { above20: title }, D04: { above20: tag } })
    assert.equal(report.status, 'PASS')
    assert.equal(report.regions.D01.maxAllowedAbove20, 12500)
    assert.equal(report.regions.D04.maxAllowedAbove20, 4100)
  }
})

test('one pixel over either threshold fails preflight', () => {
  for (const [id, title, tag] of [['D01', 12501, 4100], ['D04', 12500, 4101]]) {
    const report = evaluateMaterialV2Typography({ D01: { above20: title }, D04: { above20: tag } })
    assert.equal(report.status, 'FAIL')
    assert.equal(report.regions[id].status, 'FAIL')
  }
})

test('a missing region cannot pass', () => {
  assert.throws(() => evaluateMaterialV2Typography({ D01: { above20: 0 } }), /D04/)
})
