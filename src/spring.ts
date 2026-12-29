export type Spring = { at: number; velocity: number }
export type Feel = { stiffness: number; damping: number }

export const still = (at: number): Spring => ({ at, velocity: 0 })

export const advance = (spring: Spring, target: number, feel: Feel, dt: number): Spring => {
  const force = (target - spring.at) * feel.stiffness - spring.velocity * feel.damping
  const velocity = spring.velocity + force * dt
  return { at: spring.at + velocity * dt, velocity }
}

export const approach = (value: number, target: number, rate: number, dt: number) =>
  value + (target - value) * (1 - Math.exp(-rate * dt))

export const isRestless = (spring: Spring, target: number) =>
  Math.abs(spring.velocity) > 0.004 || Math.abs(spring.at - target) > 0.001
