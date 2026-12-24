// One lullaby for the whole game, played by the browser itself. Each act has its own pace and instruments, every round bends it further,
// and on the last night it loses its notes one by one.
import type { Stage } from './game.ts'

export type Scene = Stage | 'night'
interface Style { beat: number; root: number; scale: number[]; lead: Voice; low: Voice; every: number; wet: number; high?: number }
interface Voice { wave: OscillatorType; loud: number; attack: number; fade: number; octave: number; over?: number }

const MAJOR = [0, 2, 4, 5, 7, 9, 11], DORIAN = [0, 2, 3, 5, 7, 9, 10], LYDIAN = [0, 2, 4, 6, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10]
const box: Voice = { wave: 'sine', loud: 0.5, attack: 0.004, fade: 1.5, octave: 1, over: 4 }
const pluck: Voice = { wave: 'triangle', loud: 0.5, attack: 0.006, fade: 0.75, octave: 0 }
const reed: Voice = { wave: 'triangle', loud: 0.34, attack: 0.09, fade: 1.1, octave: 0, over: 2 }
const glass: Voice = { wave: 'sine', loud: 0.42, attack: 0.35, fade: 3.4, octave: 1 }
const pad: Voice = { wave: 'triangle', loud: 0.2, attack: 0.9, fade: 3.6, octave: -1 }
const bass: Voice = { wave: 'triangle', loud: 0.42, attack: 0.02, fade: 1.1, octave: -2 }

/** `beat` is the length of one, `every` how many bars go by between two verses, and `wet` how much of it echoes. */
const STYLES: Record<Scene, Style> = {
  farm: { beat: 0.5, root: 60, scale: MAJOR, lead: pluck, low: bass, every: 2, wet: 0.16 },
  country: { beat: 0.42, root: 62, scale: DORIAN, lead: reed, low: bass, every: 2, wet: 0.2 },
  planet: { beat: 0.46, root: 57, scale: MINOR, lead: pluck, low: pad, every: 1, wet: 0.24 },
  space: { beat: 0.82, root: 60, scale: LYDIAN, lead: glass, low: pad, every: 2, wet: 0.5 },
  dream: { beat: 0.68, root: 65, scale: MAJOR, lead: box, low: pad, every: 1, wet: 0.42 },
  undo: { beat: 0.76, root: 60, scale: MAJOR, lead: box, low: pad, every: 1, wet: 0.45 },
  night: { beat: 0.9, root: 60, scale: MAJOR, lead: box, low: pad, every: 3, wet: 0.45 },
}
/** Steps of the scale and how many beats each is held, in bars of three. Null is a rest. */
const VERSES: [number | null, number][][] = [
  [[4, 2], [2, 1], [4, 2], [2, 1], [5, 1], [4, 1], [2, 1], [1, 3], [3, 2], [1, 1], [3, 2], [1, 1], [4, 1], [2, 1], [1, 1], [0, 3]],
  [[0, 1], [2, 1], [4, 1], [7, 3], [6, 1], [5, 1], [3, 1], [4, 3], [5, 2], [3, 1], [4, 2], [2, 1], [1, 1], [2, 1], [1, 1], [0, 3]],
  [[4, 3], [null, 1], [2, 1], [4, 1], [5, 3], [null, 3], [3, 3], [null, 1], [1, 1], [3, 1], [2, 3], [0, 3]],
]
/** The chord under each bar. */
const CHORDS = [0, 0, 3, 4, 3, 3, 4, 0]

export const music = { volume: 0.5, scene: 'farm' as Scene, round: 1, done: 0, plain: false }

let ctx: AudioContext | null = null, out: GainNode, echo: GainNode
let playing: Scene | null = null, at = 0, bar = 0, verse = 0, note = 0, beat = 0

function open() {
  ctx = new AudioContext()
  const soft = ctx.createBiquadFilter(), delay = ctx.createDelay(1), back = ctx.createGain()
  out = ctx.createGain(); echo = ctx.createGain()
  soft.type = 'lowpass'; soft.frequency.value = 2600
  delay.delayTime.value = 0.41; back.gain.value = 0.42
  echo.connect(delay); delay.connect(back); back.connect(delay); delay.connect(soft)
  out.connect(soft); out.connect(echo)
  soft.connect(ctx.destination)
}
function sound(v: Voice, midi: number, when: number, long: number, loud = 1) {
  const c = ctx!, env = c.createGain(), end = when + v.attack + v.fade + long * 0.4, top = v.loud * loud * music.volume * 0.32
  env.gain.setValueAtTime(0, when)
  env.gain.linearRampToValueAtTime(top, when + v.attack)
  env.gain.exponentialRampToValueAtTime(0.0001, end)
  env.connect(out)
  const tones: [number, number][] = [[1, 1], ...(v.over ? [[v.over, 0.16] as [number, number]] : [])]
  for (const [times, share] of tones) {
    const o = c.createOscillator(), g = c.createGain()
    o.type = v.wave
    o.frequency.value = 440 * 2 ** ((midi + v.octave * 12 - 69) / 12) * times
    // The second round is a little out of tune, and by the third it sags.
    if (!music.plain && music.round > 1) { o.detune.setValueAtTime((Math.random() - 0.5) * (music.round > 2 ? 60 : 34), when); if (music.round > 2) o.detune.linearRampToValueAtTime(-70, end) }
    g.gain.value = share
    o.connect(g).connect(env)
    o.start(when); o.stop(end)
  }
}
/** Writes down the next bars a little before they are due. */
function ahead() {
  if (!music.volume || document.hidden || !navigator.userActivation?.hasBeenActive) { if (ctx?.state === 'running') ctx.suspend(); return }
  if (!ctx) open()
  const c = ctx!
  if (c.state === 'suspended') { c.resume(); at = 0 }
  if (playing !== music.scene || at < c.currentTime) { if (playing !== music.scene) { bar = verse = note = 0; beat = 0 } playing = music.scene; at = c.currentTime + 0.15 }
  const style = STYLES[playing], odd = music.plain ? 1 : music.round, scale = odd > 2 ? MINOR : style.scale
  out.gain.setTargetAtTime(1, c.currentTime, 0.3); echo.gain.value = style.wet
  const pitch = (step: number) => style.root + scale[((step % 7) + 7) % 7] + Math.floor(step / 7) * 12
  while (at < c.currentTime + 1.4) {
    const one = style.beat * (odd > 2 ? 1.18 : 1), sung = bar < 8
    if (beat % 3 === 0) {
      const root = CHORDS[bar % 8]
      sound(style.low, pitch(root), at, one * 3)
      if (style.low === pad) { sound(pad, pitch(root + 2), at, one * 3, 0.7); sound(pad, pitch(root + 4), at, one * 3, 0.6) }
    } else if (style.low === bass) sound(pluck, pitch(CHORDS[bar % 8] + (beat % 3 === 1 ? 2 : 4)), at, one, 0.34)
    if (sung) {
      // By the third round the tune runs backwards.
      const tune = odd === 3 ? [...VERSES[verse % 3]].reverse() : VERSES[verse % 3]
      let from = 0
      for (note = 0; note < tune.length && from < beat; note++) from += tune[note][1]
      if (from === beat && note < tune.length) {
        const [step, long] = tune[note]
        // On the last night fewer and fewer of the notes are left.
        if (step !== null && !(music.scene === 'undo' && Math.random() < music.done * 0.7)) sound(style.lead, pitch(step), at + Math.random() * 0.018, one * long, 0.85 + Math.random() * 0.15)
      }
    }
    at += one
    if (++beat % 3 === 0 && ++bar >= 8 + style.every * 2) { bar = beat = 0; verse++ }
  }
}
setInterval(ahead, 250)
document.addEventListener('visibilitychange', ahead)
