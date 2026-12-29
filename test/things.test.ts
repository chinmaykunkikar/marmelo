import assert from 'node:assert/strict'
import { test } from 'node:test'
import { HALF_LENGTH, HEIGHT } from '../src/geometry.ts'
import { createJelly } from '../src/jelly.ts'
import { createThing } from '../src/things.ts'

const FRAME = 1 / 60
const HOME = { x: -1.98, z: 0.02 }
const PIXELS_PER_UNIT = 200
const at = (across: number, down: number) => ({ clientX: across * PIXELS_PER_UNIT, clientY: down * PIXELS_PER_UNIT })
const OVER_BAR = at(0.6, -0.3)

class FakeButton extends EventTarget {
  style: Record<string, string> = {}
  classList = { add() {}, remove() {}, toggle() {} }
  querySelector = () => new FakeButton()
  querySelectorAll = () => [new FakeButton(), new FakeButton()]
  setPointerCapture() {}
}

function setUp({ calm = false } = {}) {
  const button = new FakeButton()
  const seen: string[] = []
  const landings: number[] = []
  const thing = createThing(button as unknown as HTMLButtonElement, {
    home: () => HOME,
    reach: { x: 1, z: 0.1 },
    locate: (event) => ({ across: event.clientX / PIXELS_PER_UNIT, down: event.clientY / PIXELS_PER_UNIT }),
    wake() {},
    land({ x }) {
      seen.push('land')
      landings.push(x)
    },
    leave: () => seen.push('leave'),
    tap: () => seen.push('tap'),
  })
  const point = (type: string, where: { clientX: number; clientY: number }, more = {}) =>
    button.dispatchEvent(Object.assign(new Event(type), { button: 0, buttons: 1, pointerId: 1, detail: 1, ...where, ...more }))
  const wait = (seconds: number) => {
    for (let t = 0; t < seconds; t += FRAME) thing.step(FRAME, () => HEIGHT, calm)
  }
  const drag = (to: { clientX: number; clientY: number }) => {
    point('pointerdown', at(HOME.x, 0))
    point('pointermove', to)
    point('lostpointercapture', to)
  }
  return { thing, seen, landings, point, wait, drag }
}

test('lands where it was let go, even before the next frame is drawn', () => {
  const { thing, landings, wait, drag } = setUp()
  drag(OVER_BAR)
  wait(1.5)
  assert.ok(thing.isSeated())
  assert.ok(Math.abs(landings[0] - 0.6) < 0.01, `landed at ${landings[0]}`)
  assert.equal(thing.isMoving(), false)
})

test('goes home when let go anywhere else', () => {
  const { thing, seen, wait, drag } = setUp()
  drag(at(0.6, 1.4))
  assert.ok(thing.isMoving())
  wait(2)
  assert.equal(thing.isSeated(), false)
  assert.equal(thing.isMoving(), false)
  assert.deepEqual(seen, [])
})

test('lets go when the button came up outside the window', () => {
  const { thing, point, wait } = setUp()
  point('pointerdown', at(HOME.x, 0))
  point('pointermove', OVER_BAR)
  point('pointermove', OVER_BAR, { buttons: 0 })
  wait(1.5)
  assert.ok(thing.isSeated())
})

test('rests while it is held still', () => {
  const { thing, point, wait } = setUp()
  point('pointerdown', at(HOME.x, 0))
  point('pointermove', OVER_BAR)
  wait(FRAME)
  assert.ok(thing.isMoving())
  wait(1.5)
  assert.equal(thing.isMoving(), false)
})

test('a press that outlasts its stay on the bar is not a tap', () => {
  const { thing, seen, point, wait } = setUp()
  thing.goToBar({ x: 0, z: 0 })
  wait(1.5)
  point('pointerdown', OVER_BAR)
  thing.goHome()
  point('lostpointercapture', OVER_BAR)
  point('click', OVER_BAR)
  assert.deepEqual(seen, ['land', 'leave'])
})

test('a double click is one tap', () => {
  const { seen, point } = setUp()
  point('click', OVER_BAR, { detail: 1 })
  point('click', OVER_BAR, { detail: 2 })
  assert.deepEqual(seen, ['tap'])
})

test('stays within reach at the end of the bar', () => {
  const { landings, wait, drag } = setUp()
  drag(at(HALF_LENGTH, -0.3))
  wait(1.5)
  assert.equal(landings[0], 1)
})

test('leaves the bar once when it is sent home', () => {
  const { thing, seen, wait } = setUp()
  thing.goToBar({ x: 0, z: 0 })
  wait(1.5)
  thing.goHome()
  wait(2)
  assert.deepEqual(seen, ['land', 'leave'])
})

test('a drag is not also a tap, but a tap is', () => {
  const { seen, point, wait, drag } = setUp()
  drag(at(0.6, 1.4))
  point('click', OVER_BAR)
  wait(1)
  assert.deepEqual(seen, [])
  point('pointerdown', OVER_BAR)
  point('lostpointercapture', OVER_BAR)
  point('click', OVER_BAR)
  assert.deepEqual(seen, ['tap'])
})

test('moves without springs when motion is reduced', () => {
  const { thing, seen, wait } = setUp({ calm: true })
  thing.goToBar({ x: 0, z: 0 })
  wait(FRAME)
  assert.ok(thing.isSeated())
  assert.deepEqual(seen, ['land'])
})

test('asks for one more frame after a jump, so a still pebble can settle into its dent', () => {
  const jelly = createJelly()
  const mood = { touches: [], hovered: false, calm: true }
  jelly.step(FRAME, mood)
  jelly.step(FRAME, mood)
  assert.equal(jelly.isRestless(), false)
  jelly.step(FRAME, { ...mood, load: { x: 0, z: 0 } })
  assert.equal(jelly.isRestless(), true)
  jelly.step(FRAME, { ...mood, load: { x: 0, z: 0 } })
  assert.equal(jelly.isRestless(), false)
})

test('a resting pebble holds the jelly down until it is lifted', () => {
  const jelly = createJelly()
  const settle = (load?: { x: number; z: number }) => {
    for (let t = 0; t < 3; t += FRAME) jelly.step(FRAME, { touches: [], load, hovered: false, calm: false })
  }
  settle({ x: 0.55, z: 0 })
  assert.ok(jelly.surfaceAt(0.55) < HEIGHT * 0.5)
  assert.ok(jelly.surfaceAt(-0.8) > HEIGHT * 0.9)
  assert.equal(jelly.isRestless(), false)
  settle()
  assert.ok(Math.abs(jelly.surfaceAt(0.55) - HEIGHT) < 0.02)
})
