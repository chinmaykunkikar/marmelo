import assert from 'node:assert/strict'
import { test } from 'node:test'
import { alongBar, HALF_LENGTH } from '../src/geometry.ts'
import { createJelly, heightAt } from '../src/jelly.ts'
import { SCALE, zoneAt } from '../src/tones.ts'

const FRAME = 1 / 60
const idle = { touches: [], hovered: false, calm: false }
const touchAt = (x: number) => ({ ...idle, touches: [{ x, z: 0, startX: x, startZ: 0 }] })

const run = (jelly: ReturnType<typeof createJelly>, mood: Parameters<typeof jelly.step>[1], seconds: number, dt = FRAME) => {
  for (let t = 0; t < seconds; t += dt) jelly.step(dt, mood)
}
const heights = (jelly: ReturnType<typeof createJelly>) =>
  Array.from({ length: 41 }, (_, i) => heightAt(jelly.pose().crown, i / 40))

test('rises to a level rest and stops moving', () => {
  const jelly = createJelly()
  run(jelly, idle, 3)
  assert.equal(jelly.isRestless(), false)
  for (const height of heights(jelly)) assert.ok(Math.abs(height - 1) < 0.01)
})

for (const x of [-HALF_LENGTH, -0.9, 0, 0.7, HALF_LENGTH]) {
  test(`dents deepest under a finger at ${x} and barely anywhere else`, () => {
    const jelly = createJelly()
    run(jelly, touchAt(x), 3)
    const profile = heights(jelly)
    const lowest = profile.indexOf(Math.min(...profile)) / 40
    assert.ok(Math.abs(lowest - alongBar(x)) < 0.08, `lowest at ${lowest}`)
    assert.ok(Math.min(...profile) < 0.5)
    const farEnd = x > 0 ? profile[0] : profile[40]
    assert.ok(farEnd > 0.85 && farEnd < 1.05, `far end at ${farEnd}`)
  })
}

test('letting go wobbles past level, then settles', () => {
  const jelly = createJelly()
  run(jelly, touchAt(0), 2)
  jelly.strike(0, 9)
  const middle = Array.from({ length: 20 }, () => {
    jelly.step(FRAME, idle)
    return heightAt(jelly.pose().crown, 0.5)
  })
  assert.ok(Math.max(...middle) > 1.2)
  run(jelly, idle, 3)
  assert.equal(jelly.isRestless(), false)
})

test('letting go in the middle sends the wobble out to the ends', () => {
  const jelly = createJelly()
  run(jelly, touchAt(0), 2)
  jelly.strike(0, 9)
  const farEnd = Array.from({ length: 60 }, () => {
    jelly.step(FRAME, idle)
    return heightAt(jelly.pose().crown, 0.95)
  })
  assert.ok(Math.max(...farEnd) - Math.min(...farEnd) > 0.18)
})

test('stays finite through hard hits on a slow computer', () => {
  const jelly = createJelly()
  for (let i = 0; i < 200; i++) {
    jelly.strike(0.4, 18)
    jelly.step(0.05, touchAt(0.4))
  }
  assert.ok(heights(jelly).every((height) => Math.abs(height) < 5))
})

test('each eighth of the bar has its own rising tone', () => {
  const zones = SCALE.map((_, i) => zoneAt(((i + 0.5) / SCALE.length - 0.5) * 2 * HALF_LENGTH))
  assert.deepEqual(zones, SCALE.map((_, i) => i))
  assert.equal(zoneAt(HALF_LENGTH), SCALE.length - 1)
  assert.deepEqual(SCALE, SCALE.toSorted((a, b) => a - b))
})
