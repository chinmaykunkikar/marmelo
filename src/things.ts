import { clamp, HALF_DEPTH, HALF_LENGTH, HEIGHT, TILT_COS, TILT_SIN } from './geometry.ts'
import { advance, approach, isRestless, still, type Feel } from './spring.ts'

export type Spot = { x: number; z: number }
export type Point = { across: number; down: number }
type Goal = Spot & { onBar: boolean }
type Grip = { id: number; startX: number; startY: number; from: Point; drag?: { offset: Point; at: Point } }

type Habits = {
  home: () => Spot
  reach: Spot
  locate: (event: PointerEvent) => Point
  wake: () => void
  land: (spot: Spot) => void
  leave: (spot: Spot) => void
  tap: () => void
}

const SLIDE: Feel = { stiffness: 210, damping: 25 }
const RAISE: Feel = { stiffness: 460, damping: 36 }
const GRAVITY = 24
const CLEARANCE = 0.16
const ARRIVED = 0.05
const DRAG_AFTER = 4
const GENEROUS = 0.12
const LONGEST_STEP = 0.008
const LIGHT_DRIFT = { across: 0.42, down: 0.62 * TILT_COS }
const FAR_SHADOW = 0.5

const isOverBar = ({ across, down }: Point) =>
  Math.abs(across) < HALF_LENGTH + GENEROUS &&
  down < HALF_DEPTH * TILT_COS + GENEROUS &&
  down > -HALF_DEPTH * TILT_COS - HEIGHT * TILT_SIN - GENEROUS

export function createThing(element: HTMLButtonElement, habits: Habits) {
  const [closeShadow, farShadow] = element.querySelectorAll<HTMLElement>('.shadow')
  const body = element.querySelector<HTMLElement>('.body')!

  let goal: Goal = { ...habits.home(), onBar: false }
  let x = still(goal.x)
  let z = still(goal.z)
  let y = still(0)
  let ground = 0
  let landed = true
  let grip: Grip | undefined
  let dragged = false

  const position = (): Point => ({ across: x.at, down: z.at * TILT_COS - y.at * TILT_SIN })
  const isSeated = () => landed && goal.onBar
  const beneath = () => (isOverBar(position()) ? HEIGHT : 0)

  function lift() {
    if (grip) dragged = true
    if (isSeated()) habits.leave(goal)
    landed = false
    habits.wake()
  }

  function goTo(next: Goal) {
    lift()
    goal = next
  }

  const goHome = () => goTo({ ...habits.home(), onBar: false })
  const goToBar = (spot: Spot) =>
    goTo({
      x: clamp(spot.x, -habits.reach.x, habits.reach.x),
      z: clamp(spot.z, -habits.reach.z, habits.reach.z),
      onBar: true,
    })

  function slideNearHome(by: Spot = { x: 0, z: 0 }) {
    if (grip || goal.onBar) return
    const home = habits.home()
    goal = { x: home.x + by.x, z: home.z + by.z, onBar: false }
    habits.wake()
  }

  function land(floor: number) {
    y = still(floor)
    landed = true
    if (goal.onBar) habits.land(goal)
  }

  function fall(floor: number, dt: number) {
    const velocity = y.velocity - GRAVITY * dt
    const at = y.at + velocity * dt
    if (at <= floor) return land(floor)
    y = { at, velocity }
  }

  function holdAt({ across, down }: Point) {
    x = still(across)
    z = still((down + y.at * TILT_SIN) / TILT_COS)
  }

  function move(floor: number, dt: number) {
    const carried = beneath() + CLEARANCE
    ground = approach(ground, beneath(), 20, dt)

    if (grip?.drag) {
      y = advance(y, carried, RAISE, dt)
      return holdAt(grip.drag.at)
    }
    x = advance(x, goal.x, SLIDE, dt)
    z = advance(z, goal.z, SLIDE, dt)
    if (landed) y = still(floor)
    else if (Math.hypot(goal.x - x.at, goal.z - z.at) > ARRIVED) y = advance(y, carried, RAISE, dt)
    else fall(floor, dt)
  }

  function jump(floor: number) {
    if (grip?.drag) {
      ground = isOverBar(grip.drag.at) ? HEIGHT : 0
      y = still(ground + CLEARANCE)
      return holdAt(grip.drag.at)
    }
    ground = goal.onBar ? HEIGHT : 0
    x = still(goal.x)
    z = still(goal.z)
    y = still(floor)
    if (!landed) land(floor)
  }

  function step(dt: number, surfaceAt: (x: number) => number, calm: boolean) {
    const floor = goal.onBar ? surfaceAt(goal.x) : 0
    if (calm) return jump(floor)
    const steps = Math.ceil(dt / LONGEST_STEP)
    for (let i = 0; i < steps; i++) move(floor, dt / steps)
  }

  function isMoving() {
    if (Math.abs(ground - beneath()) > 0.002) return true
    if (grip?.drag) return isRestless(y, beneath() + CLEARANCE)
    return !landed || isRestless(x, goal.x) || isRestless(z, goal.z)
  }

  function place(scale: number, sway = 0, tilt = 0) {
    const { across, down } = position()
    const height = Math.max(0, y.at - ground)
    const lifted = Math.min(1, height / (CLEARANCE / 2))
    const onBar = ground / HEIGHT
    const shift = `translate(${height * LIGHT_DRIFT.across * scale}px, ${height * (TILT_SIN + LIGHT_DRIFT.down) * scale}px)`
    element.style.transform = `translate(${(across + sway) * scale}px, ${down * scale}px)`
    element.classList.toggle('away', onBar > 0.1)
    element.classList.toggle('raised', !landed)
    body.style.transform = `rotate(${tilt}rad)`
    closeShadow.style.transform = shift
    closeShadow.style.opacity = String((1 - lifted) * (1 - onBar))
    farShadow.style.transform = shift
    farShadow.style.opacity = String(FAR_SHADOW * Math.max(lifted, onBar))
  }

  function letGo(event: PointerEvent) {
    if (grip?.id !== event.pointerId) return
    const wasDragged = grip.drag
    grip = undefined
    element.classList.remove('held')
    if (!wasDragged) return
    holdAt(wasDragged.at)
    if (isOverBar(wasDragged.at)) goToBar({ x: x.at, z: z.at })
    else goHome()
  }

  function follow(event: PointerEvent) {
    if (grip?.id !== event.pointerId) return
    if (event.buttons === 0) return letGo(event)
    if (!grip.drag && Math.hypot(event.clientX - grip.startX, event.clientY - grip.startY) < DRAG_AFTER) return

    if (!grip.drag) lift()
    const { from } = grip
    const { across, down } = position()
    const pointer = habits.locate(event)
    const offset = grip.drag?.offset ?? { across: across - from.across, down: down - from.down }
    const at = { across: pointer.across + offset.across, down: pointer.down + offset.down }
    grip = { ...grip, drag: { offset, at } }
    habits.wake()
  }

  element.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || grip) return
    element.setPointerCapture(event.pointerId)
    element.classList.add('held')
    grip = { id: event.pointerId, startX: event.clientX, startY: event.clientY, from: habits.locate(event) }
    dragged = false
  })
  element.addEventListener('pointermove', follow)
  element.addEventListener('lostpointercapture', letGo)
  element.addEventListener('mousedown', (event) => event.preventDefault())
  element.addEventListener('contextmenu', (event) => event.preventDefault())
  element.addEventListener('click', (event) => {
    const isDoubleClick = event.detail > 1
    const endsDrag = dragged && event.detail > 0
    if (!isDoubleClick && !endsDrag) habits.tap()
  })
  element.addEventListener('keydown', (event) => {
    if (event.repeat) event.preventDefault()
  })

  return { step, place, isMoving, isSeated, slideNearHome, goHome, goToBar }
}
