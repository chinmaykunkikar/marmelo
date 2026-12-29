export const HALF_LENGTH = 1.63
export const HALF_DEPTH = 0.34
export const HEIGHT = 0.48

const TILT = (35 * Math.PI) / 180
export const TILT_COS = Math.cos(TILT)
export const TILT_SIN = Math.sin(TILT)

export const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

export const alongBar = (x: number) => clamp(x / (2 * HALF_LENGTH) + 0.5, 0, 1)
