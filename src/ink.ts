import { createPass } from './gl.ts'
import { alongBar, clamp, HALF_DEPTH, HALF_LENGTH } from './geometry.ts'
import inkFragment from './shaders/ink.frag?raw'

type Drop = {
  id: number
  x: number
  z: number
  size: number
  age: number
  poured: number
  held: boolean
  baked: number
  dye: number[]
}
type Stroke = [x: number, z: number, dx: number, dz: number]

const toChannels = (hex: string) =>
  [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255) as [number, number, number]

const DYES = ['#d95a45', '#34355a', '#f7c948', '#a9cbe8', '#fbf6ea', '#e8743f'].map(toChannels)
const CLEAR = toChannels('#fbf6ea')

const SHEET = { width: 1536, height: 472 }
const MAX_DROPS = 8
const BLOOM_SECONDS = 0.55
const POUR_AFTER = 0.3
const POUR_SPEED = 0.34
const MOST_POURED = 1.2
const STROKE_STEP = 0.05
const MAX_STROKE_STEPS = 24
const STILL: Stroke = [0, 0, 0, 0]

const radiusOf = ({ age, size, poured }: Drop) => {
  const remaining = 1 - Math.min(1, age / BLOOM_SECONDS)
  return size * (1 - remaining ** 4) + poured
}

const unbakedRadius = (drop: Drop) => Math.sqrt(Math.max(0, radiusOf(drop) ** 2 - drop.baked ** 2))

const isGrowing = (drop: Drop) => drop.held || drop.age < BLOOM_SECONDS

const age = (drop: Drop, dt: number): Drop => {
  const pours = drop.held && drop.age > POUR_AFTER
  return {
    ...drop,
    age: drop.age + dt,
    poured: pours ? Math.min(MOST_POURED, drop.poured + dt * POUR_SPEED) : drop.poured,
  }
}

export function createInk(gl: WebGL2RenderingContext) {
  const pass = createPass(gl, inkFragment)

  const createSheet = () => {
    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texStorage2D(gl.TEXTURE_2D, 6, gl.RGBA8, SHEET.width, SHEET.height)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    const target = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, target)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    gl.clearColor(...CLEAR, 1)
    gl.clear(gl.COLOR_BUFFER_BIT)
    return { texture, target }
  }

  let settled = createSheet()
  let spare = createSheet()
  const shown = createSheet()

  let drops: Drop[] = []
  let poured = 0
  let stale = true

  function paint(target: typeof shown, wet: Drop[], stroke: Stroke) {
    pass.use()
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.target)
    gl.viewport(0, 0, SHEET.width, SHEET.height)
    gl.bindTexture(gl.TEXTURE_2D, settled.texture)
    gl.uniform2f(pass.at('uHalf'), HALF_LENGTH, HALF_DEPTH)
    gl.uniform1i(pass.at('uDropCount'), wet.length)
    if (wet.length) {
      gl.uniform3fv(pass.at('uDrops'), wet.flatMap((drop) => [drop.x, drop.z, unbakedRadius(drop)]))
      gl.uniform3fv(pass.at('uDyes'), wet.flatMap((drop) => drop.dye))
    }
    gl.uniform4f(pass.at('uStroke'), ...stroke)
    pass.draw()
  }

  function bake(wet: Drop[], stroke: Stroke = STILL) {
    paint(spare, wet, stroke)
    ;[settled, spare] = [spare, settled]
    stale = true
  }

  function bakeOldest() {
    bake(drops.slice(0, 1))
    drops = drops.slice(1)
  }

  function bakeAll() {
    if (!drops.length) return
    bake(drops)
    const newest = drops.at(-1)
    drops = drops
      .filter((drop) => drop.held || (drop === newest && isGrowing(drop)))
      .map((drop) => ({ ...drop, baked: radiusOf(drop) }))
  }

  function pour(x: number, z: number, size = 0.14 + Math.random() * 0.1, dye = poured % DYES.length) {
    if (drops.length === MAX_DROPS) bakeOldest()
    const id = poured++
    drops = [...drops, { id, x, z, size, age: 0, poured: 0, held: false, baked: 0, dye: DYES[dye] }]
    return id
  }

  function hold(id: number, held: boolean) {
    drops = drops.map((drop) => (drop.id === id ? { ...drop, held } : drop))
  }

  function stir(x: number, z: number, dx: number, dz: number) {
    bakeAll()
    const steps = Math.min(MAX_STROKE_STEPS, Math.ceil(Math.hypot(dx, dz) / STROKE_STEP))
    for (let i = 1; i <= steps; i++) {
      const behind = 1 - i / steps
      bake([], [x - dx * behind, z - dz * behind, dx / steps, dz / steps])
    }
  }

  function step(dt: number) {
    drops = drops.map((drop) => age(drop, dt))
    while (drops.length && !isGrowing(drops[0])) bakeOldest()
  }

  function finishBlooming() {
    drops = drops.map((drop) => ({ ...drop, age: Math.max(drop.age, BLOOM_SECONDS) }))
  }

  function refresh() {
    if (stale || drops.length) {
      paint(shown, drops, STILL)
      gl.bindTexture(gl.TEXTURE_2D, shown.texture)
      gl.generateMipmap(gl.TEXTURE_2D)
      stale = false
    }
    return shown.texture
  }

  function copyAround(x: number, reach: number) {
    refresh()
    const width = Math.round((reach / HALF_LENGTH) * SHEET.width)
    const left = clamp(Math.round(alongBar(x) * SHEET.width - width / 2), 0, SHEET.width - width)
    const pixels = new Uint8ClampedArray(width * SHEET.height * 4)
    const copy = gl.createBuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, shown.target)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, copy)
    gl.bufferData(gl.PIXEL_PACK_BUFFER, pixels.length, gl.STREAM_READ)
    gl.readPixels(left, 0, width, SHEET.height, gl.RGBA, gl.UNSIGNED_BYTE, 0)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
    const copied = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!
    gl.flush()

    return function collect() {
      gl.clientWaitSync(copied, 0, 0)
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, copy)
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, pixels)
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
      gl.deleteBuffer(copy)
      gl.deleteSync(copied)
      return new ImageData(pixels, width, SHEET.height)
    }
  }

  return { pour, hold, stir, step, finishBlooming, refresh, copyAround, isWet: () => drops.length > 0 }
}

export type Ink = ReturnType<typeof createInk>
