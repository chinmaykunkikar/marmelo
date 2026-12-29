import { alongBar } from './geometry.ts'

export const SCALE = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25]

const PARTIALS = [
  { ratio: 1, level: 1, startsAt: 1.06 },
  { ratio: 0.5, level: 0.8, startsAt: 1.5 },
  { ratio: 2.756, level: 0.2, startsAt: 1 },
]
const PEAK = 0.11
const SILENCE = 0.0001
const ATTACK = 0.006
const GLIDE = 0.05
const RING = 0.42

export const zoneAt = (x: number) => Math.min(SCALE.length - 1, Math.floor(alongBar(x) * SCALE.length))

export function createTones() {
  let context: AudioContext | undefined
  let waiting: (() => void) | undefined

  function resume() {
    context
      ?.resume()
      .then(() => {
        waiting?.()
        waiting = undefined
      })
      .catch(() => {})
  }

  function play(zone: number, level: number) {
    context ??= new AudioContext()
    const audio = context
    if (audio.state === 'running') return ring(audio, zone, level)
    waiting = () => ring(audio, zone, level)
    resume()
  }

  function ring(context: AudioContext, zone: number, level: number) {
    const now = context.currentTime
    const envelope = new GainNode(context, { gain: SILENCE })
    envelope.gain.setValueAtTime(SILENCE, now)
    envelope.gain.exponentialRampToValueAtTime(PEAK * level, now + ATTACK)
    envelope.gain.exponentialRampToValueAtTime(SILENCE, now + RING)
    envelope.connect(context.destination)

    for (const partial of PARTIALS) {
      const frequency = SCALE[zone] * partial.ratio
      const oscillator = new OscillatorNode(context, { frequency: frequency * partial.startsAt })
      oscillator.frequency.setValueAtTime(frequency * partial.startsAt, now)
      oscillator.frequency.exponentialRampToValueAtTime(frequency, now + GLIDE)
      oscillator.connect(new GainNode(context, { gain: partial.level })).connect(envelope)
      oscillator.start(now)
      oscillator.stop(now + RING)
    }
  }

  return { play, resume }
}
