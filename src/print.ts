import { HALF_DEPTH, TILT_COS, TILT_SIN } from './geometry.ts'

const VIEW = { halfWidth: 0.47, halfHeight: 0.34 }
const SHEET = { halfWidth: 0.4, halfDepth: 0.25, turn: 0.06 }
const MARGIN = 0.042
const EDGE = 0.006
const SIZE = { width: 520, height: 376 }

const INKED = { halfWidth: SHEET.halfWidth - MARGIN, halfDepth: SHEET.halfDepth - MARGIN }
export const PRINT_REACH = (HALF_DEPTH * INKED.halfWidth) / INKED.halfDepth

const SAVED = { width: 1600, height: 1060, margin: 110, paper: '#f8f6f0' }

const turned = (x: number, z: number) => ({
  x: Math.cos(SHEET.turn) * x + Math.sin(SHEET.turn) * z,
  z: Math.cos(SHEET.turn) * z - Math.sin(SHEET.turn) * x,
})

const curl = ({ x, z }: { x: number; z: number }) => {
  const corner = Math.max(0, ((x - 0.13) + (z - 0.03) * 0.8) / Math.hypot(1, 0.8))
  return 1.25 * corner * corner + 0.006
}

const ragged = (along: number) => 0.0014 * (Math.sin(along * 71) + Math.sin(along * 163 + 1) + Math.sin(along * 311 + 2))

export function onSheet(column: number, row: number) {
  const across = ((column + 0.5) / SIZE.width) * 2 * VIEW.halfWidth - VIEW.halfWidth
  const down = ((row + 0.5) / SIZE.height) * 2 * VIEW.halfHeight - VIEW.halfHeight
  let spot = turned(across, down / TILT_COS)
  for (let i = 0; i < 6; i++) spot = turned(across, (down + curl(spot) * TILT_SIN) / TILT_COS)
  return spot
}

function traceSheet() {
  const traced = []
  for (let row = 0; row < SIZE.height; row++) {
    for (let column = 0; column < SIZE.width; column++) {
      const { x, z } = onSheet(column, row)
      const outside = Math.max(Math.abs(x) - INKED.halfWidth + ragged(z), Math.abs(z) - INKED.halfDepth + ragged(x + 3))
      if (outside > 0) continue
      traced.push({
        pixel: (row * SIZE.width + column) * 4,
        u: Math.min(0.999, Math.max(0, x / INKED.halfWidth / 2 + 0.5)),
        v: Math.min(0.999, Math.max(0, z / INKED.halfDepth / 2 + 0.5)),
        cover: Math.min(1, -outside / EDGE),
      })
    }
  }
  return traced
}

export function createPrint(canvas: HTMLCanvasElement, blank: HTMLImageElement) {
  Object.assign(canvas, SIZE)
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  const traced = traceSheet()
  let blankSheet: ImageData | undefined
  let ink: ImageData | undefined

  blank.decode().then(() => {
    context.drawImage(blank, 0, 0, SIZE.width, SIZE.height)
    blankSheet = context.getImageData(0, 0, SIZE.width, SIZE.height)
  })

  function make(taken: ImageData) {
    if (!blankSheet) return false
    ink = taken
    const sheet = new ImageData(blankSheet.data.slice(), SIZE.width, SIZE.height)
    const { data, width, height } = taken

    for (const { pixel, u, v, cover } of traced) {
      const corner = (Math.floor(v * (height - 1)) * width + Math.floor(u * (width - 1))) * 4
      for (let channel = 0; channel < 3; channel++) {
        const at = corner + channel
        const mean = (data[at] + data[at + 4] + data[at + width * 4] + data[at + width * 4 + 4]) / 4
        sheet.data[pixel + channel] *= 1 - cover + (cover * mean) / 255
      }
    }
    context.putImageData(sheet, 0, 0)
    return true
  }

  function save() {
    if (!ink) return
    const plate = new OffscreenCanvas(ink.width, ink.height)
    plate.getContext('2d')!.putImageData(ink, 0, 0)

    const page = Object.assign(document.createElement('canvas'), { width: SAVED.width, height: SAVED.height })
    const brush = page.getContext('2d')!
    brush.fillStyle = SAVED.paper
    brush.fillRect(0, 0, SAVED.width, SAVED.height)
    brush.imageSmoothingQuality = 'high'
    brush.globalCompositeOperation = 'multiply'
    const width = SAVED.width - 2 * SAVED.margin
    const height = (width * ink.height) / ink.width
    brush.drawImage(plate, SAVED.margin, (SAVED.height - height) / 2, width, height)

    page.toBlob((blob) => {
      if (!blob) return
      const url = URL.createObjectURL(blob)
      Object.assign(document.createElement('a'), { href: url, download: 'marmelo-print.png' }).click()
      setTimeout(URL.revokeObjectURL, 60_000, url)
    })
  }

  return { make, save }
}
