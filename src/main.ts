import '@fontsource/instrument-sans/latin-500.css'
import './style.css'
import { clamp, HALF_DEPTH, HALF_LENGTH, HEIGHT, TILT_COS, TILT_SIN } from './geometry.ts'
import { createGlass, type Frame, type Light } from './glass.ts'
import { createInk } from './ink.ts'
import { createJelly, type Touch } from './jelly.ts'
import { createOpening } from './opening.ts'
import { createTones, zoneAt } from './tones.ts'

type Finger = Touch & { stirredX: number; stirredZ: number; stirring: boolean; drop: number; zone: number }
type FingerId = number | 'key'

const STIR_AFTER = 0.06
const GOLDEN_STEP = 0.382
const LONGEST_FRAME = 0.05
const SLOW_FRAME = 24
const SLOW_FRAMES_ALLOWED = 24
const LAMP_AT_REST: Light = { x: -0.2, z: -2.4, glow: 0 }
const LAMP_FOLLOW = 0.75

const find = <T extends Element>(selector: string) => document.querySelector<T>(selector)!
const bar = find<HTMLButtonElement>('.bar')
const canvas = find<HTMLCanvasElement>('canvas')
const countLabel = find<HTMLSpanElement>('.count')
const calm = matchMedia('(prefers-reduced-motion: reduce)')

function start(gl: WebGL2RenderingContext) {
  const page = getComputedStyle(document.body)
    .backgroundColor.match(/[\d.]+/g)!
    .slice(0, 3)
    .map((channel) => Number(channel) / 255) as [number, number, number]

  const ink = createInk(gl)
  const jelly = createJelly()
  const draw = createGlass(gl, page)
  const tones = createTones()
  const opening = createOpening(ink, jelly.strike)

  const fingers = new Map<FingerId, Finger>()
  let isOpening = true
  let hovered = false
  let pointer: { x: number; y: number } | undefined
  let light = LAMP_AT_REST
  let presses = 0
  let fervour = 0
  let keyAlong = 0.5

  let frame: Frame
  let pixelRatio = 2
  let slowFrames = 0
  let lastTime = 0
  let running = false

  function measure() {
    const area = canvas.getBoundingClientRect()
    const own = bar.getBoundingClientRect()
    const scale = own.width / (2 * HALF_LENGTH)
    frame = {
      width: area.width,
      height: area.height,
      pixelRatio,
      scale,
      originX: own.x - area.x + own.width / 2,
      originY: own.bottom - area.y - scale * HALF_DEPTH * TILT_COS,
    }
    canvas.width = Math.round(area.width * pixelRatio)
    canvas.height = Math.round(area.height * pixelRatio)
  }

  function render() {
    draw(ink.refresh(), frame, jelly.pose(), light)
  }

  function toWorld({ x, y }: { x: number; y: number }) {
    const area = canvas.getBoundingClientRect()
    return {
      across: (x - area.x - frame.originX) / frame.scale,
      down: (y - area.y - frame.originY) / frame.scale,
    }
  }

  function lampTarget(): Light {
    const glow = fingers.size ? 1 : Number(hovered) * 0.4
    if (!pointer) return { ...LAMP_AT_REST, glow }
    const { across, down } = toWorld(pointer)
    return { x: across * LAMP_FOLLOW, z: clamp((down - HEIGHT) * LAMP_FOLLOW - 0.3, -4, 2), glow }
  }

  function moveLight(dt: number) {
    const target = lampTarget()
    const follow = 1 - Math.exp(-9 * dt)
    const brighten = 1 - Math.exp(-14 * dt)
    light = {
      x: light.x + (target.x - light.x) * follow,
      z: light.z + (target.z - light.z) * follow,
      glow: light.glow + (target.glow - light.glow) * brighten,
    }
    return Math.abs(target.x - light.x) + Math.abs(target.z - light.z) + Math.abs(target.glow - light.glow) > 0.004
  }

  function stirWithFingers() {
    for (const [id, finger] of fingers) {
      const stirring = finger.stirring || Math.hypot(finger.x - finger.startX, finger.z - finger.startZ) > STIR_AFTER
      const dx = finger.x - finger.stirredX
      const dz = finger.z - finger.stirredZ
      if (!stirring || Math.hypot(dx, dz) < 0.002) continue
      if (!finger.stirring) ink.hold(finger.drop, false)
      ink.stir(finger.x, finger.z, dx, dz)
      fingers.set(id, { ...finger, stirring, stirredX: finger.x, stirredZ: finger.z })
    }
  }

  function easeOffWhenSlow(interval: number) {
    slowFrames = Math.max(0, slowFrames + (interval > SLOW_FRAME ? 1 : -0.5))
    if (slowFrames <= SLOW_FRAMES_ALLOWED || pixelRatio <= 1) return
    pixelRatio -= 0.5
    slowFrames = 0
    measure()
  }

  function tick(now: number) {
    const interval = now - lastTime
    const dt = clamp(interval / 1000, 0.001, LONGEST_FRAME)
    lastTime = now
    easeOffWhenSlow(interval)

    if (isOpening) isOpening = opening.step(dt)
    fervour *= Math.exp(-1.1 * dt)
    stirWithFingers()
    ink.step(dt)
    jelly.step(dt, { touches: [...fingers.values()], hovered, calm: calm.matches })
    const lightIsMoving = moveLight(dt)

    render()

    running = isOpening || fingers.size > 0 || ink.isWet() || jelly.isRestless() || lightIsMoving
    if (running) requestAnimationFrame(tick)
  }

  function wake() {
    if (running) return
    running = true
    lastTime = performance.now()
    requestAnimationFrame(tick)
  }

  function press(id: FingerId, x: number, z: number) {
    isOpening = false
    presses += 1
    countLabel.textContent = `${presses.toLocaleString()} ${presses === 1 ? 'press' : 'presses'}`
    fervour = Math.min(1, fervour + 0.13)
    const drop = ink.pour(x, z)
    ink.hold(drop, true)
    const zone = zoneAt(x)
    fingers.set(id, { x, z, startX: x, startZ: z, stirredX: x, stirredZ: z, stirring: false, drop, zone })
    tones.play(zone, 1)
    wake()
  }

  function drag(id: FingerId, x: number, z: number) {
    const finger = fingers.get(id)
    if (!finger) return
    const zone = zoneAt(x)
    fingers.set(id, { ...finger, x, z, zone })
    if (zone === finger.zone) return
    tones.play(zone, 0.6)
    if (!calm.matches) jelly.strike(x, -5)
  }

  function release(id: FingerId) {
    const finger = fingers.get(id)
    if (!finger) return
    ink.hold(finger.drop, false)
    fingers.delete(id)
    tones.resume()
    if (!calm.matches) jelly.strike(finger.x, 9 + 9 * fervour)
    wake()
  }

  function pressSomewhereNew() {
    keyAlong = (keyAlong + GOLDEN_STEP) % 1
    press('key', (keyAlong - 0.5) * 1.7 * HALF_LENGTH, (Math.random() - 0.5) * HALF_DEPTH)
  }

  function surfacePoint(event: PointerEvent): [x: number, z: number] {
    const { across, down } = toWorld(event)
    const depth = (down + HEIGHT * 0.75 * TILT_SIN) / TILT_COS
    return [clamp(across, -HALF_LENGTH, HALF_LENGTH), clamp(depth, -HALF_DEPTH, HALF_DEPTH)]
  }

  function setHovered(value: boolean) {
    hovered = value
    wake()
  }

  bar.addEventListener('pointerenter', (event) => setHovered(event.pointerType !== 'touch'))
  bar.addEventListener('pointerleave', () => setHovered(false))
  bar.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return
    bar.setPointerCapture(event.pointerId)
    press(event.pointerId, ...surfacePoint(event))
  })
  bar.addEventListener('pointermove', (event) => drag(event.pointerId, ...surfacePoint(event)))
  bar.addEventListener('lostpointercapture', (event) => release(event.pointerId))
  bar.addEventListener('mousedown', (event) => event.preventDefault())
  bar.addEventListener('contextmenu', (event) => event.preventDefault())
  bar.addEventListener('click', (event) => {
    if (event.detail > 0) return
    pressSomewhereNew()
    setTimeout(release, 90, 'key')
  })

  addEventListener('pointermove', (event) => {
    if (event.buttons === 0) release(event.pointerId)
    if (event.pointerType === 'touch') return
    pointer = { x: event.clientX, y: event.clientY }
    wake()
  })
  document.documentElement.addEventListener('pointerleave', () => {
    pointer = undefined
    wake()
  })

  const playsBar = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return false
    return event.key === ' ' || (event.key === 'Enter' && document.activeElement === bar)
  }
  addEventListener('keydown', (event) => {
    if (!playsBar(event)) return
    event.preventDefault()
    if (!event.repeat && !fingers.has('key')) pressSomewhereNew()
  })
  addEventListener('keyup', (event) => {
    if (event.key !== ' ' && event.key !== 'Enter') return
    event.preventDefault()
    release('key')
  })
  addEventListener('blur', () => [...fingers.keys()].forEach(release))

  canvas.addEventListener('webglcontextlost', (event) => event.preventDefault())
  canvas.addEventListener('webglcontextrestored', () => location.reload())

  if (calm.matches) {
    opening.skipToEnd()
    isOpening = false
  }
  measure()
  wake()
  new ResizeObserver(() => {
    measure()
    render()
  }).observe(bar)
}

const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' })
if (gl) {
  start(gl)
} else {
  countLabel.textContent = 'This needs a browser with WebGL 2'
}
