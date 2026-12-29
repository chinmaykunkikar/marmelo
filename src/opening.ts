import { HALF_LENGTH } from './geometry.ts'
import type { Ink } from './ink.ts'

const FIRST_DROPS = [
  { x: -0.2, z: 0.05, size: 0.42 },
  { x: -0.78, z: -0.12, size: 0.3 },
  { x: 0.66, z: 0.04, size: 0.34 },
  { x: 0.28, z: -0.14, size: 0.26 },
  { x: -0.44, z: 0.14, size: 0.12 },
  { x: 0.92, z: 0.05, size: 0.26 },
  { x: -0.95, z: 0.1, size: 0.24 },
  { x: 0.08, z: 0.1, size: 0.13 },
  { x: -0.6, z: 0.02, size: 0.26 },
  { x: 0.46, z: 0.05, size: 0.16 },
  { x: 0.8, z: -0.08, size: 0.12 },
]
const FIRST_DROP_AT = 0.2
const DROP_GAP = 0.055
const SWIRL_AT = 0.95
const SWIRL_SECONDS = 0.9
const CALM_SWIRL_STEPS = 60

const swirl = (progress: number) => ({
  x: (progress * 1.8 - 0.9) * HALF_LENGTH,
  z: Math.sin(progress * 11) * 0.15,
})

export function createOpening(ink: Ink, strike: (x: number, speed: number) => void) {
  let elapsed = 0
  let dropped = 0
  let swirled = 0

  function dropNext() {
    const { x, z, size } = FIRST_DROPS[dropped++]
    ink.pour(x * HALF_LENGTH, z, size)
    strike(x * HALF_LENGTH, -3)
  }

  function swirlTo(progress: number) {
    const from = swirl(swirled)
    const to = swirl(progress)
    ink.stir(to.x, to.z, to.x - from.x, to.z - from.z)
    strike(to.x, -1.2)
    swirled = progress
  }

  function step(dt: number) {
    elapsed += dt
    while (dropped < FIRST_DROPS.length && elapsed > FIRST_DROP_AT + dropped * DROP_GAP) dropNext()
    if (elapsed > SWIRL_AT && swirled < 1) swirlTo(Math.min(1, (elapsed - SWIRL_AT) / SWIRL_SECONDS))
    return swirled < 1
  }

  function skipToEnd() {
    while (dropped < FIRST_DROPS.length) {
      dropNext()
      ink.finishBlooming()
    }
    for (let i = 1; i <= CALM_SWIRL_STEPS; i++) swirlTo(i / CALM_SWIRL_STEPS)
  }

  return { step, skipToEnd }
}
