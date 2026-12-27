// Every act has music of its own, played by the browser itself. They all start small and gain parts as the act goes on. The lullaby
// is for the farm, the nights and the dream, every round bends it all further, and on the last night it loses its notes one by one.
import type { Stage } from './game.ts'

export type Scene = Stage | 'night'
type Tune = [number | null, number][]
/** A part under the tune: when in the bar, which step above the chord (or one of several), and from how far into the act. */
interface Part { v: Voice; on: number; step: number | number[]; long: number; loud?: number; from?: number; chance?: number }
interface Style {
  beat: number; root: number; scale: number[]; lead: Voice; wet: number
  meter: number; chords: number[]; tunes: Tune[]; under: Part[]; rest: number // bars without a tune between two verses
  round?: number[] // the tune again, a bar later each time, from these points of the act on
}
interface Voice { wave: OscillatorType | 'noise' | 'thump'; loud: number; attack: number; fade: number; octave: number; over?: number }

const MAJOR = [0, 2, 4, 5, 7, 9, 11], DORIAN = [0, 2, 3, 5, 7, 9, 10], LYDIAN = [0, 2, 4, 6, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10]
const box: Voice = { wave: 'sine', loud: 0.5, attack: 0.004, fade: 1.5, octave: 1, over: 4 }
const pluck: Voice = { wave: 'triangle', loud: 0.5, attack: 0.006, fade: 0.75, octave: 0 }
const reed: Voice = { wave: 'triangle', loud: 0.34, attack: 0.09, fade: 1.1, octave: 0, over: 2 }
const glass: Voice = { wave: 'sine', loud: 0.42, attack: 0.35, fade: 3.4, octave: 1 }
const pad: Voice = { wave: 'triangle', loud: 0.2, attack: 0.9, fade: 3.6, octave: -1 }
const bass: Voice = { wave: 'triangle', loud: 0.42, attack: 0.02, fade: 1.1, octave: -2 }

const tip: Voice = { wave: 'triangle', loud: 0.5, attack: 0.003, fade: 0.2, octave: 0 }
// Low, but not so low that a phone cannot play it.
const deep: Voice = { wave: 'triangle', loud: 0.3, attack: 1.6, fade: 4.5, octave: -1, over: 2 }
const star: Voice = { wave: 'sine', loud: 0.16, attack: 0.01, fade: 2.6, octave: 2 }
const drum: Voice = { wave: 'thump', loud: 0.7, attack: 0.003, fade: 0.22, octave: 0 }
const brush: Voice = { wave: 'noise', loud: 0.22, attack: 0.002, fade: 0.07, octave: 0 }

/** Steps of the scale and how many beats each is held. Null is a rest. */
const LULLABY: Tune[] = [
  [[4, 2], [2, 1], [4, 2], [2, 1], [5, 1], [4, 1], [2, 1], [1, 3], [3, 2], [1, 1], [3, 2], [1, 1], [4, 1], [2, 1], [1, 1], [0, 3]],
  [[0, 1], [2, 1], [4, 1], [7, 3], [6, 1], [5, 1], [3, 1], [4, 3], [5, 2], [3, 1], [4, 2], [2, 1], [1, 1], [2, 1], [1, 1], [0, 3]],
  [[4, 3], [null, 1], [2, 1], [4, 1], [5, 3], [null, 3], [3, 3], [null, 1], [1, 1], [3, 1], [2, 3], [0, 3]],
]
const HOMELY = [0, 0, 3, 4, 3, 3, 4, 0]
const waltz: Part[] = [{ v: bass, on: 0, step: 0, long: 3 }, { v: pluck, on: 1, step: 2, long: 1, loud: 0.34 }, { v: pluck, on: 2, step: 4, long: 1, loud: 0.34 }]
const hum = (long: number, from = 0): Part[] => [{ v: pad, on: 0, step: 0, long, from }, { v: pad, on: 0, step: 2, long, loud: 0.7, from }, { v: pad, on: 0, step: 4, long, loud: 0.6, from }]
const all = (v: Voice, on: number[], step: number[], long: number, loud: number, from = 0): Part[] => on.map((at, k) => ({ v, on: at, step: step[k % step.length], long, loud, from }))

const STYLES: Record<Scene, Style> = {
  // The lullaby, as anyone would hum it.
  farm: { beat: 0.5, root: 60, scale: MAJOR, lead: pluck, wet: 0.16, meter: 3, chords: HOMELY, tunes: LULLABY, rest: 4, under: [...waltz, ...all(box, [0.5, 1.5, 2.5], [4, 7, 4], 0.5, 0.2, 0.6)] },
  // A dance for the market, with the looms clacking along.
  country: {
    beat: 0.37, root: 62, scale: DORIAN, lead: reed, wet: 0.16, meter: 4, chords: [0, 0, -1, 0, 0, 3, -1, 0], rest: 4,
    tunes: [
      [[4, 1], [4, 0.5], [5, 0.5], [4, 1], [2, 1], [0, 1], [2, 1], [4, 2], [3, 1], [3, 0.5], [4, 0.5], [3, 1], [1, 1], [2, 1], [0, 1], [4, 2], [7, 1], [7, 0.5], [6, 0.5], [4, 1], [2, 1], [5, 1], [3, 1], [5, 1], [7, 1], [6, 1], [3, 1], [1, 1], [3, 1], [2, 0.5], [1, 0.5], [0, 3]],
      [[0, 0.5], [1, 0.5], [2, 1], [4, 1], [2, 1], [4, 1.5], [5, 0.5], [4, 2], [3, 0.5], [4, 0.5], [3, 1], [1, 1], [3, 1], [2, 1], [4, 1], [0, 2], [7, 1.5], [6, 0.5], [4, 1], [7, 1], [5, 1], [7, 1], [5, 1], [3, 1], [6, 1], [4, 0.5], [3, 0.5], [1, 2], [0, 4]],
    ],
    under: [...all(bass, [0, 2], [0, 4], 1, 0.9), ...all(pluck, [1, 3], [2, 2], 0.5, 0.36), ...all(pluck, [1, 3], [4, 4], 0.5, 0.3), ...all(brush, [0.5, 1, 1.5, 2.5, 3, 3.5], [0], 0, 0.6, 0.2), ...all(drum, [0, 2], [0], 0, 0.35, 0.5)],
  },
  // A march. It is taking the world, after all.
  planet: {
    beat: 0.45, root: 57, scale: MINOR, lead: reed, wet: 0.2, meter: 4, chords: [0, -2, -1, 0, 3, 0, -1, 0], rest: 2,
    tunes: [
      [[0, 1.5], [2, 0.5], [4, 2], [5, 1.5], [4, 0.5], [2, 2], [3, 1.5], [2, 0.5], [1, 1], [3, 1], [4, 3], [null, 1], [7, 1.5], [6, 0.5], [5, 2], [4, 1.5], [2, 0.5], [4, 2], [3, 1], [1, 1], [3, 1], [6, 1], [7, 3], [null, 1]],
      [[7, 2], [4, 2], [5, 2], [2, 1], [5, 1], [6, 2], [3, 1], [1, 1], [2, 1.5], [1, 0.5], [0, 2], [5, 1], [5, 0.5], [6, 0.5], [7, 2], [4, 2], [2, 2], [3, 1.5], [4, 0.5], [3, 1], [1, 1], [0, 3], [null, 1]],
    ],
    under: [...all(bass, [0, 1.5, 2], [0, 0, 4], 1, 0.9), ...all(drum, [0, 2], [0], 0, 0.8), ...all(brush, [1, 3, 3.5], [0], 0, 1), ...hum(4, 0.15), ...all(brush, [1.75, 2.5], [0], 0, 0.6, 0.35), ...all(pluck, [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], [7, 4, 2, 4], 0.5, 0.2, 0.55)],
  },
  // Hardly a tune: something very deep, a few far lights, and now and then a bit of the lullaby from a long way off.
  space: {
    beat: 1, root: 53, scale: LYDIAN, lead: glass, wet: 0.7, meter: 4, chords: [0, 0, 1, 1, -2, -2, 1, 0], rest: 4,
    tunes: [
      [[4, 4], [null, 1], [7, 3], [8, 4], [null, 2], [5, 2], [7, 3], [5, 1], [2, 4], [3, 3], [5, 1], [4, 4]],
      [[null, 2], [2, 2], [4, 4], [3, 2], [5, 2], [8, 4], [9, 4], [7, 4], [5, 4], [null, 4]],
      [[4, 2], [2, 2], [4, 4], [5, 2], [3, 2], [1, 4], [2, 2], [0, 2], [5, 4], [3, 4], [4, 4]],
    ],
    under: [
      { v: deep, on: 0, step: 0, long: 4 }, { v: deep, on: 2, step: 4, long: 3, loud: 0.5 }, ...[0.5, 1.75, 2.25, 3.5].map((on) => ({ v: star, on, step: [0, 2, 4, 7, 9], long: 1, chance: 0.45 })), ...hum(4, 0.25),
      ...all(box, [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], [0, 4, 7, 9, 7, 4, 2, 4], 0.5, 0.17, 0.5), ...all(star, [0.25, 1.25, 2.75], [11, 9, 14], 1, 0.8, 0.75),
    ],
  },
  // The lullaby once more, on a music box that never quite stops.
  dream: { beat: 0.66, root: 65, scale: MAJOR, lead: box, wet: 0.42, meter: 3, chords: HOMELY, tunes: LULLABY, rest: 2, under: [...hum(3), ...all(box, [0, 0.5, 1, 1.5, 2, 2.5], [0, 2, 4, 7, 4, 2], 0.5, 0.2, 0.3)] },
  // On tiptoe, so that nobody wakes up. The clock on the wall keeps time.
  house: {
    beat: 0.4, root: 55, scale: DORIAN, lead: tip, wet: 0.3, meter: 4, chords: [0, 0, 3, 0, 0, -1, 3, 0], rest: 4,
    tunes: [
      [[0, 1], [null, 1], [2, 1], [null, 1], [4, 0.5], [5, 0.5], [4, 1], [null, 2], [5, 1], [null, 1], [3, 1], [null, 1], [4, 0.5], [3, 0.5], [2, 1], [null, 2], [0, 0.5], [2, 0.5], [4, 1], [7, 1], [null, 1], [6, 1], [3, 1], [null, 2], [5, 0.5], [3, 0.5], [5, 0.5], [7, 0.5], [5, 1], [null, 1], [4, 1], [2, 1], [0, 1], [null, 1]],
      [[7, 1], [null, 3], [4, 1], [null, 1], [2, 1], [null, 1], [3, 0.5], [5, 0.5], [3, 1], [null, 2], [2, 1], [null, 1], [0, 1], [null, 1], [null, 2], [0, 0.5], [1, 0.5], [2, 1], [1, 1], [null, 1], [3, 1], [null, 1], [5, 1], [3, 1], [null, 2], [0, 1], [null, 3]],
    ],
    under: [...all({ ...tip, octave: -1 }, [0, 2], [0, 4], 0.5, 0.8), ...all(brush, [0, 1, 2, 3], [0], 0, 0.4), ...all(tip, [1, 3], [2, 4], 0.3, 0.35, 0.25), ...all({ ...tip, octave: 1 }, [2.5, 3.5], [7, 4], 0.3, 0.25, 0.6)],
  },
  // Somebody large, breathing. The heart is already there to be heard.
  body: {
    beat: 0.85, root: 52, scale: MINOR, lead: { ...reed, attack: 0.25, fade: 1.8 }, wet: 0.45, meter: 3, chords: [0, 0, -2, -2, 3, 3, 0, 0], rest: 4,
    tunes: [[[0, 3], [2, 2], [1, 1], [0, 3], [-2, 3], [3, 3], [5, 2], [3, 1], [2, 2], [1, 1], [0, 3]], [[4, 3], [2, 3], [5, 2], [4, 1], [2, 3], [3, 2], [5, 1], [7, 3], [4, 2], [2, 1], [0, 3]]],
    under: [{ v: deep, on: 0, step: 0, long: 3 }, ...hum(3, 0.2), ...all(glass, [1.5], [4], 1, 0.3, 0.5)],
  },
  // A round: one tune, then two of the same, then three.
  cell: {
    beat: 0.56, root: 62, scale: DORIAN, lead: box, wet: 0.4, meter: 3, chords: [0, 0, 0, 0, 0, 0, 0, 0], rest: 3, round: [0.12, 0.5],
    tunes: [[[0, 1], [2, 1], [4, 1], [4, 2], [2, 1], [6, 2], [4, 1], [4, 3], [7, 1], [6, 1], [4, 1], [4, 1], [2, 1], [4, 1], [2, 2], [0, 1], [0, 3]], [[7, 3], [4, 1], [6, 1], [7, 1], [6, 1], [4, 1], [2, 1], [4, 3], [2, 1], [4, 1], [6, 1], [7, 2], [4, 1], [2, 1], [4, 1], [2, 1], [0, 3]]],
    under: [{ v: pad, on: 0, step: 0, long: 3 }, { v: pad, on: 0, step: 4, long: 3, loud: 0.7 }, ...all(tip, [0, 1, 2], [0, 4, 2], 0.4, 0.3, 0.3)],
  },
  // Two patterns that never line up, like the light through the gaps.
  slits: {
    beat: 0.62, root: 64, scale: LYDIAN, lead: glass, wet: 0.55, meter: 4, chords: [0, 1, 0, 1, -2, 1, 0, 0], rest: 2,
    tunes: [[[4, 4], [5, 4], [7, 4], [8, 4], [7, 2], [5, 2], [3, 4], [4, 4], [null, 4]], [[null, 2], [7, 2], [8, 3], [7, 1], [4, 4], [3, 4], [5, 4], [5, 2], [3, 2], [2, 4], [4, 4]]],
    under: [{ v: pad, on: 0, step: 0, long: 4 }, ...all(box, [0, 0.75, 1.5, 2.25, 3, 3.75], [0, 2, 4, 7, 4, 2], 0.5, 0.26), ...all(pluck, [0, 1, 2, 3], [4, 7, 2, 7], 0.6, 0.22, 0.25), ...[0.5, 2.5].map((on) => ({ v: star, on, step: [4, 7, 9, 11], long: 1, chance: 0.5, from: 0.55 }))],
  },
  undo: { beat: 0.76, root: 60, scale: MAJOR, lead: box, wet: 0.45, meter: 3, chords: HOMELY, tunes: LULLABY, rest: 2, under: hum(3) },
  night: { beat: 0.9, root: 60, scale: MAJOR, lead: box, wet: 0.45, meter: 3, chords: HOMELY, tunes: LULLABY, rest: 6, under: hum(3) },
}

/** Evens out how loud the acts are to the ear. */
const LEVEL: Record<Scene, number> = { farm: 1.5, country: 1.25, planet: 2, space: 0.8, dream: 0.67, house: 2.6, body: 2.5, cell: 0.62, slits: 0.62, undo: 0.8, night: 0.75 }

export const music = { volume: 0.5, scene: 'farm' as Scene, round: 1, done: 0, plain: false, hushed: false }

export interface Note { v: Voice; midi: number; at: number; long: number; loud: number }
/** Everything that sounds in one bar, `at` in beats. */
export function score(scene: Scene, bar: number, verse: number, now = music): Note[] {
  const style = STYLES[scene], { meter, chords, tunes } = style, odd = now.plain ? 1 : now.round, scale = odd > 2 ? MINOR : style.scale, notes: Note[] = [], length = chords.length
  const pitch = (step: number) => style.root + scale[((step % 7) + 7) % 7] + Math.floor(step / 7) * 12
  const root = chords[bar % length], part = bar + verse * 100
  for (const p of style.under) {
    if ((p.from ?? 0) > now.done || (p.chance !== undefined && Math.random() > p.chance)) continue
    const step = typeof p.step === 'number' ? p.step : p.step[Math.floor(Math.random() * p.step.length)]
    notes.push({ v: p.v, midi: pitch(root + step), at: p.on, long: p.long, loud: p.loud ?? 1 })
  }
  // By the third round the tunes run backwards.
  const one = tunes[verse % tunes.length], tune = odd === 3 ? [...one].reverse() : one, late = [0, ...(style.round ?? []).filter((from) => now.done >= from).map((_, k) => k + 1)]
  for (const k of late) {
    let from = 0
    for (const [step, long] of tune) {
      const at = from - (bar - k) * meter
      from += long
      // On the last night fewer and fewer of the notes are left.
      if (at < 0 || at >= meter || step === null || (scene === 'undo' && Math.random() < now.done * 0.7)) continue
      notes.push({ v: style.lead, midi: pitch(step) + (k === 1 ? -12 : 0), at, long, loud: (0.85 + ((part * 7 + at * 3) % 5) * 0.03) * (k ? 0.6 : 1) })
    }
  }
  return notes
}
export const tempo = (scene: Scene, now = music) => STYLES[scene].beat * (!now.plain && now.round > 2 ? 1.18 : 1)

let ctx: AudioContext | null = null, out: GainNode, echo: GainNode, bus: GainNode, hiss: AudioBuffer
let playing: Scene | null = null, at = 0, bar = 0, verse = 0

function open() {
  ctx = new AudioContext()
  const soft = ctx.createBiquadFilter(), delay = ctx.createDelay(1), back = ctx.createGain()
  out = ctx.createGain(); echo = ctx.createGain(); out.gain.value = 0
  soft.type = 'lowpass'; soft.frequency.value = 2600
  delay.delayTime.value = 0.41; back.gain.value = 0.42
  echo.connect(delay); delay.connect(back); back.connect(delay); delay.connect(soft)
  out.connect(soft); out.connect(echo)
  soft.connect(ctx.destination)
  hiss = ctx.createBuffer(1, ctx.sampleRate / 4, ctx.sampleRate)
  const data = hiss.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
}
function sound(v: Voice, midi: number, when: number, long: number, loud = 1) {
  const c = ctx!, env = c.createGain(), end = when + v.attack + v.fade + long * 0.4
  env.gain.setValueAtTime(0, when)
  env.gain.linearRampToValueAtTime(v.loud * loud, when + v.attack)
  env.gain.exponentialRampToValueAtTime(0.0001, end)
  env.connect(bus)
  if (v.wave === 'noise') { const n = c.createBufferSource(); n.buffer = hiss; n.connect(env); n.start(when); n.stop(end); return }
  if (v.wave === 'thump') { const o = c.createOscillator(); o.frequency.setValueAtTime(125, when); o.frequency.exponentialRampToValueAtTime(48, when + 0.12); o.connect(env); o.start(when); o.stop(end); return }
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
/** Writes down the next bar a little before it is due. */
function ahead() {
  if (!music.volume || document.hidden || !navigator.userActivation?.hasBeenActive) { if (ctx?.state === 'running') ctx.suspend(); return }
  if (!ctx) open()
  const c = ctx!
  if (c.state === 'suspended') { c.resume(); at = 0 }
  if (playing !== music.scene || at < c.currentTime) {
    // The last act's music fades out while the next one starts.
    if (playing !== music.scene) {
      const old = bus
      if (old) { old.gain.setTargetAtTime(0, c.currentTime, 0.5); setTimeout(() => old.disconnect(), 9000) }
      bus = c.createGain(); bus.gain.value = LEVEL[music.scene]; bus.connect(out)
      bar = verse = 0
      echo.gain.setTargetAtTime(STYLES[music.scene].wet, c.currentTime, 0.6)
      at = c.currentTime + (playing ? 1.1 : 0.15)
    } else at = c.currentTime + 0.15
    playing = music.scene
  }
  out.gain.setTargetAtTime((music.hushed ? 0.3 : 1) * music.volume * 0.32, c.currentTime, 0.15)
  const style = STYLES[playing], one = tempo(playing)
  while (at < c.currentTime + 1.2) {
    for (const n of score(playing, bar, verse)) sound(n.v, n.midi, at + n.at * one + Math.random() * 0.012, n.long * one, n.loud)
    at += style.meter * one
    if (++bar >= style.chords.length + style.rest) { bar = 0; verse++ }
  }
}
// The rest is for a page that can be heard.
if (typeof document !== 'undefined') {
  setInterval(ahead, 250)
  document.addEventListener('visibilitychange', ahead)
}
