import { alongBar } from './geometry.ts'

export const SCALE = [196, 220, 246.94, 293.66, 369.99, 392, 440, 493.88]

const PARTIALS = [
  { ratio: 1, level: 1, ring: 0.95 },
  { ratio: 2, level: 0.3, ring: 0.45 },
  { ratio: 5.4, level: 0.05, ring: 0.09 },
]
const PEAK = 0.13
const SILENCE = 0.0001
const ATTACK = 0.008
const DROPLET_FROM = 0.9
const GLIDE = 0.06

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
    if (audio.state === 'running') return sound(audio, zone, level)
    waiting = () => sound(audio, zone, level)
    resume()
  }

  function sound(context: AudioContext, zone: number, level: number) {
    const now = context.currentTime
    for (const { ratio, level: share, ring } of PARTIALS) {
      const frequency = SCALE[zone] * ratio
      const envelope = new GainNode(context, { gain: SILENCE })
      envelope.gain.setValueAtTime(SILENCE, now)
      envelope.gain.exponentialRampToValueAtTime(PEAK * level * share, now + ATTACK)
      envelope.gain.exponentialRampToValueAtTime(SILENCE, now + ring)

      const oscillator = new OscillatorNode(context, { frequency: frequency * DROPLET_FROM })
      oscillator.frequency.setValueAtTime(frequency * DROPLET_FROM, now)
      oscillator.frequency.exponentialRampToValueAtTime(frequency, now + GLIDE)
      oscillator.connect(envelope).connect(context.destination)
      oscillator.start(now)
      oscillator.stop(now + ring)
    }
  }

  return { play, resume }
}
