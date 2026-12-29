import { alongBar } from './geometry.ts'

export type Touch = { x: number; z: number; startX: number; startZ: number }
export type Mood = { touches: Touch[]; hovered: boolean; calm: boolean }

type Spring = { at: number; velocity: number }
type Feel = { stiffness: number; damping: number }

const MODE_COUNT = 7
const PROFILE_SAMPLES = 64
const LONGEST_STEP = 0.004

const DENT_WIDTH = 0.1
const DENT_DEPTH = 0.66
const PRESSED_SINK = 0.07
const HOVER_LIFT = 0.05

const SHEAR_REACH = { x: 0.16, z: 0.1 }
const SHEAR_FEEL: Feel = { stiffness: 420, damping: 9 }
const POKE_DEPTH = 0.1
const POKE_FEEL: Feel = { stiffness: 700, damping: 22 }

const MODE_FEEL: Feel[] = Array.from({ length: MODE_COUNT }, (_, k) => ({
  stiffness: 560 + 350 * k,
  damping: 10 + 2.6 * k,
}))

const asleep: Spring = { at: 0, velocity: 0 }

const bump = (distance: number) => Math.exp(-(distance * distance) / (2 * DENT_WIDTH * DENT_WIDTH))

const toModes = (profile: (along: number) => number) =>
  Array.from({ length: MODE_COUNT }, (_, k) => {
    const weights = Array.from({ length: PROFILE_SAMPLES }, (_, i) => {
      const along = (i + 0.5) / PROFILE_SAMPLES
      return profile(along) * Math.cos(k * Math.PI * along)
    })
    const mean = weights.reduce((sum, weight) => sum + weight, 0) / PROFILE_SAMPLES
    return k === 0 ? mean : 2 * mean
  })

const COSINE_POWERS = Array.from({ length: MODE_COUNT }).reduce<number[][]>((rows, _, k) => {
  if (k < 2) return [...rows, Array.from({ length: MODE_COUNT }, (_, power) => Number(power === k))]
  const [older, newer] = rows.slice(-2)
  return [...rows, older.map((value, power) => 2 * (newer[power - 1] ?? 0) - value)]
}, [])

const toPolynomial = (modes: number[]) =>
  modes.map((_, power) => modes.reduce((sum, mode, k) => sum + mode * COSINE_POWERS[k][power], 0))

export const heightAt = (crown: number[], along: number) =>
  crown.reduceRight((height, coefficient) => height * Math.cos(Math.PI * along) + coefficient, 0)

const advance = (spring: Spring, target: number, feel: Feel, dt: number): Spring => {
  const force = (target - spring.at) * feel.stiffness - spring.velocity * feel.damping
  const velocity = spring.velocity + force * dt
  return { at: spring.at + velocity * dt, velocity }
}

const approach = (value: number, target: number, rate: number, dt: number) =>
  value + (target - value) * (1 - Math.exp(-rate * dt))

const isRestless = (spring: Spring, target: number) =>
  Math.abs(spring.velocity) > 0.004 || Math.abs(spring.at - target) > 0.001

const modeTargets = ({ touches, hovered }: Mood) => {
  const dents = toModes((along) => Math.max(0, ...touches.map((touch) => bump(along - alongBar(touch.x)))))
  const rest = 1 + (hovered ? HOVER_LIFT : 0) - (touches.length ? PRESSED_SINK : 0)
  return dents.map((dent, k) => (k === 0 ? rest : 0) - dent * DENT_DEPTH)
}

const shearTargets = (touch?: Touch) => {
  if (!touch) return { x: 0, z: 0 }
  return {
    x: Math.tanh((touch.x - touch.startX) * 1.6) * SHEAR_REACH.x,
    z: Math.tanh((touch.z - touch.startZ) * 1.6) * SHEAR_REACH.z,
  }
}

export function createJelly() {
  let modes: Spring[] = Array.from({ length: MODE_COUNT }, () => asleep)
  let shear = { x: asleep, z: asleep }
  let poke = { x: 0, z: 0, depth: asleep }
  let presence = 0
  let restless = true

  function step(dt: number, mood: Mood) {
    const touch = mood.touches.at(-1)
    const heights = modeTargets(mood)
    const lean = shearTargets(touch)
    const depth = touch ? POKE_DEPTH : 0

    if (mood.calm) {
      modes = heights.map((at) => ({ at, velocity: 0 }))
      shear = { x: asleep, z: asleep }
      poke = { x: touch?.x ?? poke.x, z: touch?.z ?? poke.z, depth: { at: depth, velocity: 0 } }
      presence = 1
      restless = false
      return
    }

    if (touch && poke.depth.at < 0.02) poke = { ...poke, x: touch.x, z: touch.z }

    const steps = Math.ceil(dt / LONGEST_STEP)
    const slice = dt / steps
    for (let i = 0; i < steps; i++) {
      modes = modes.map((mode, k) => advance(mode, heights[k], MODE_FEEL[k], slice))
      shear = {
        x: advance(shear.x, lean.x, SHEAR_FEEL, slice),
        z: advance(shear.z, lean.z, SHEAR_FEEL, slice),
      }
      poke = {
        x: approach(poke.x, touch?.x ?? poke.x, 40, slice),
        z: approach(poke.z, touch?.z ?? poke.z, 40, slice),
        depth: advance(poke.depth, depth, POKE_FEEL, slice),
      }
    }
    presence = approach(presence, 1, 14, dt)

    restless =
      presence < 0.998 ||
      modes.some((mode, k) => isRestless(mode, heights[k])) ||
      isRestless(shear.x, lean.x) ||
      isRestless(shear.z, lean.z) ||
      isRestless(poke.depth, depth)
  }

  function strike(x: number, speed: number) {
    const centre = alongBar(x)
    const push = toModes((along) => bump(along - centre))
    modes = modes.map((mode, k) => ({ ...mode, velocity: mode.velocity + push[k] * speed }))
  }

  return {
    step,
    strike,
    isRestless: () => restless,
    pose: () => ({
      crown: toPolynomial(modes.map((mode) => mode.at)),
      shear: [shear.x.at, shear.z.at] as const,
      poke: [poke.x, poke.z, poke.depth.at] as const,
      presence,
    }),
  }
}

export type Pose = ReturnType<ReturnType<typeof createJelly>['pose']>
