import assert from 'node:assert/strict'
import { test } from 'node:test'
import { HALF_LENGTH } from '../src/geometry.ts'
import { onSheet, PRINT_REACH } from '../src/print.ts'

const CORNERS_IN_THE_IMAGE = [
  { column: 50, row: 60, x: -0.4, z: -0.25 },
  { column: 486, row: 82, x: 0.4, z: -0.25 },
  { column: 33, row: 288, x: -0.4, z: 0.25 },
  { column: 472, row: 261, x: 0.4, z: 0.25 },
]

for (const { column, row, x, z } of CORNERS_IN_THE_IMAGE) {
  test(`the print follows the paper to its corner at ${x}, ${z}`, () => {
    const spot = onSheet(column, row)
    assert.ok(Math.hypot(spot.x - x, spot.z - z) < 0.02, `found ${spot.x}, ${spot.z}`)
  })
}

test('a print fits inside the bar', () => {
  assert.ok(PRINT_REACH < HALF_LENGTH)
})
