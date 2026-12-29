import { HALF_LENGTH } from './geometry.ts'
import type { Ink } from './ink.ts'

const [RED, NAVY, YELLOW, SKY, CREAM, ORANGE] = [0, 1, 2, 3, 4, 5]

const FIRST_DROPS = [
  { x: -1.15, z: 0, size: 0.5, dye: NAVY },
  { x: -0.7, z: 0.1, size: 0.4, dye: SKY },
  { x: -0.25, z: -0.1, size: 0.42, dye: RED },
  { x: 0.25, z: 0.1, size: 0.42, dye: CREAM },
  { x: 0.7, z: -0.1, size: 0.42, dye: SKY },
  { x: 1.1, z: 0.1, size: 0.42, dye: RED },
  { x: -0.95, z: 0.05, size: 0.22, dye: CREAM },
  { x: -0.45, z: 0, size: 0.18, dye: YELLOW },
  { x: 0.05, z: 0.02, size: 0.28, dye: NAVY },
  { x: 0.5, z: 0, size: 0.2, dye: ORANGE },
  { x: 0.95, z: -0.02, size: 0.18, dye: YELLOW },
  { x: -0.98, z: -0.1, size: 0.17, dye: NAVY },
  { x: -1.16, z: 0.16, size: 0.1, dye: ORANGE },
]
const FIRST_DROP_AT = 0.2
const DROP_GAP = 0.055
const SWIRL_AT = 0.95
const SWIRL_SECONDS = 0.9
const CALM_SWIRL_STEPS = 60

const swirl = (progress: number) => ({
  x: (progress * 1.8 - 0.9) * HALF_LENGTH,
  z: Math.sin(progress * 19) * 0.27,
})

export function createOpening(ink: Ink, strike: (x: number, speed: number) => void) {
  let elapsed = 0
  let dropped = 0
  let swirled = 0

  function dropNext() {
    const { x, z, size, dye } = FIRST_DROPS[dropped++]
    ink.pour(x, z, size, dye)
    strike(x, -3)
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
