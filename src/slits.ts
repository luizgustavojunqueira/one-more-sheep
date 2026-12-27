// The last act on the way down. A fence with gaps, and sheep so small that each goes through every gap at once and lands where
// the light is: the double slit experiment. The player slides the gaps to put the bright stripes on the empty pens. No DOM.
import { fmt, halving, has, level, NO_CHEESE, per, share as percent, upgradeOffers, type Act, type Base, type Offer, type Upgrade } from './act.ts'

export const PENS = 9, LAST = 5, DEPTH = 0.95, STEPS = 14, N = PENS * STEPS
/** Sheep that each one drawn stands for. */
export const MANY = 1e9
export interface Slits extends Base {
  pens: number[]; halves: number; flock: number; gaps: number[]
  eye: number // seconds since somebody began to watch, below 0 while nobody does
  carry: number
  seek: number; aim: number[] | null // where the gaps are going by themselves
  held?: boolean
}
export const newSlits = (day: number): Slits => ({ day, time: 0, wool: 0, upgrades: [], pens: Array(PENS).fill(0), halves: 0, flock: 0, gaps: [-0.22, 0.22], eye: -40, carry: 0, seek: 0, aim: null })

export const cap = (s: Pick<Slits, 'halves'>) => 60 * 4 ** s.halves
const room = (s: Pick<Slits, 'halves'>) => cap(s) * PENS * MANY
/** What fits at the smallest size. */
export const TOTAL = room({ halves: LAST })
export const rate = (s: Slits) => 1.7 * 2.75 ** s.halves * 1.35 ** s.flock * (has(s, 'throng') ? 2 : 1) * (s.gaps.length > 2 ? 2 : 1)
export const wave = (s: Slits) => 0.24 * 0.86 ** s.halves
export const watched = (s: Slits) => s.eye > 0
export const WATCH = 14
const REST = 38
export const env = (g: number, u: number, d: number) => Math.exp(-((Math.atan2(u - g, d) / 0.95) ** 2))
/** How bright it is at a point, from 0 to 1. While somebody watches, each sheep takes one gap and the stripes are gone. */
export function light(s: Slits, u: number, d: number) {
  let re = 0, im = 0, sum = 0
  const k = 6.2832 / wave(s), n = s.gaps.length, seen = watched(s)
  for (const g of s.gaps) { if (seen) { sum += Math.exp(-(((u - g * 1.7) / 0.16) ** 2)); continue } const r = Math.hypot(u - g, d), a = env(g, u, d); re += a * Math.cos(k * r); im += a * Math.sin(k * r) }
  return seen ? Math.min(1, sum) : (re * re + im * im) / (n * n)
}
// The odds for the gaps as they are now, worked out again only when something about them changes.
const table = new Float64Array(N), odds = Array(PENS).fill(0) as number[]
let total = 0, known = ''
export function share(s: Slits) {
  const key = `${s.gaps.join()} ${s.halves} ${watched(s)}`
  if (key === known) return odds
  known = key; total = 0; odds.fill(0)
  for (let i = 0; i < N; i++) { const v = light(s, ((i + 0.5) / N) * 2 - 1, DEPTH) + 0.002; total += v; table[i] = total; odds[Math.floor(i / STEPS)] += v }
  for (let i = 0; i < PENS; i++) odds[i] /= total
  return odds
}
const pick = () => { const r = Math.random() * total; let a = 0, b = N - 1; while (a < b) { const m = (a + b) >> 1; if (table[m] < r) a = m + 1; else b = m } return a }
export const filled = (s: Slits, i: number) => s.pens[i] >= cap(s) - 0.5
export const full = (s: Slits) => s.pens.every((_, i) => filled(s, i))

export const EDGE = 0.92, APART = 0.09
/** Moves one gap. They never cross. */
export function slide(s: Slits, i: number, to: number) {
  let v = Math.max(-EDGE, Math.min(EDGE, to))
  s.gaps.forEach((g, j) => { if (j !== i && Math.abs(v - g) < APART) v = s.gaps[i] < g ? g - APART : g + APART })
  if (Math.abs(v) <= 0.95 && s.gaps.every((g, j) => j === i || Math.abs(v - g) > APART * 0.99)) s.gaps[i] = v
  s.aim = null; s.seek = 8
}
/** Tries places for the gaps and returns the one that sends most sheep where there is room, or null if this is as good. */
export function search(s: Slits, tries: number) {
  const keep = s.gaps, score = () => share(s).reduce((t, v, i) => t + v * (1 - s.pens[i] / cap(s)) ** 0.7, 0)
  let best = score() * 1.15, at = keep
  for (let k = 0; k < tries; k++) {
    const mid = Math.random() * 1.5 - 0.75, w = 0.09 + Math.random() * 0.3
    s.gaps = keep.length === 3 ? [mid - w, mid, mid + w] : [mid - w / 2, mid + w / 2]
    if (s.gaps.some((g) => Math.abs(g) > 0.93)) continue
    const v = score()
    if (v > best) { best = v; at = s.gaps }
  }
  s.gaps = keep
  return at === keep ? null : at
}
/** Closes the eye. */
export function shoo(s: Slits) { if (!watched(s)) return false; s.eye = -REST; return true }

/** Returns where each of the sheep landed, two numbers for each: the place, and 1 if there was no room. */
function tick(s: Slits, dt: number): number[] {
  s.time += dt; s.eye += dt
  if (s.eye > WATCH) s.eye = -REST
  share(s)
  s.carry += rate(s) * dt
  const n = Math.floor(s.carry), many = Math.min(n, 40), each = n / Math.max(1, many), most = cap(s), out: number[] = []
  s.carry -= n
  const hop = has(s, 'focus')
  for (let k = 0; k < many; k++) {
    let at = pick(), i = Math.floor(at / STEPS)
    // Those who find a pen full look for room, from the nearest one outwards.
    for (let d = 1; hop && d < 4 && most - s.pens[i] < 0.5; d++) for (const j of [i - d, i + d]) if (j >= 0 && j < PENS && most - s.pens[j] >= 0.5) { i = j; at = j * STEPS + (STEPS >> 1); break }
    const got = Math.min(each, most - s.pens[i])
    s.pens[i] += got; s.wool += got
    out.push(at, got < each * 0.5 ? 1 : 0)
  }
  if (has(s, 'sleepwalk') && !s.held) {
    if ((s.seek -= dt) < 0) { s.seek = 6; s.aim = search(s, 5) }
    if (s.aim) s.gaps = s.gaps.map((g, i) => g + (s.aim![i] - g) * Math.min(1, dt * 0.8))
  }
  return out
}

export const UPGRADES: Upgrade[] = [
  { id: 'gap', name: 'Third gap', effect: 'Twice as many get through, and the light gathers on fewer pens', wool: 420, at: 1 },
  { id: 'throng', name: 'Everybody at once', effect: 'Twice as many jump', wool: 0, sheep: 600 * MANY, at: 2, not: 'focus' },
  { id: 'focus', name: 'Second jump', effect: 'Whoever finds a pen full jumps on to the nearest one with room, up to three pens away', wool: 0, sheep: 600 * MANY, at: 2, not: 'throng' },
  { id: 'sleepwalk', name: 'Sleepwalking fence', effect: 'The gaps look for the empty pens by themselves', wool: 2500, at: 2 },
]
const sum = (s: Slits) => s.pens.reduce((a, b) => a + b, 0)
/** The third gap goes between the other two, which make room for it. */
function third(s: Slits) {
  const [a, b] = [...s.gaps].sort((x, y) => x - y), w = Math.max(APART, (b - a) / 2), m = Math.max(w - EDGE, Math.min(EDGE - w, (a + b) / 2))
  s.gaps = [m - w, m, m + w]
  s.aim = null
}
function offers(s: Slits): Offer<Slits>[] {
  const list: Offer<Slits>[] = []
  if (s.halves < LAST) list.push(halving('Cut in half', 'Each sheep becomes two smaller ones. Four times as many fit, and the stripes get finer', full(s) ? null : s.pens.filter((_, i) => filled(s, i)).length / PENS, 'All nine pens have to be full first', (s) => { s.pens = s.pens.map((p) => p * 2); s.halves++ }))
  list.push(...level(s, 'flock', 12, { name: 'More sheep', effect: 'More of them jump every second', wool: Math.round(110 * 2.3 ** s.flock) }))
  list.push(...upgradeOffers(s, UPGRADES, s.halves, (s, id) => { if (id === 'gap') third(s) }))
  return list
}
/** Jumps that find room, a second. */
export const landing = (s: Slits) => {
  const near = has(s, 'focus') ? 3 : 0
  return share(s).reduce((t, v, i) => t + (s.pens.some((_, j) => Math.abs(j - i) <= near && !filled(s, j)) ? v : 0), 0) * rate(s)
}
const sheep = (s: Slits) => Math.floor(sum(s) + 1e-6) * MANY
export const slits: Act<Slits> = {
  tick, offers, sheep, earns: landing,
  room, ...NO_CHEESE,
  spare: (s) => sheep(s) * 0.9, paySheep(s, n) { const k = Math.max(0, 1 - n / Math.max(1, sheep(s))); s.pens = s.pens.map((p) => p * k) },
  lambs: (s) => landing(s) * MANY,
  done: (s) => s.halves === LAST && full(s),
  progress: (s) => (s.halves + sum(s) / (cap(s) * PENS)) / (LAST + 1),
  about(s, stat) {
    if (stat === 'wool') return ['Wool', ['They jump', per(rate(s))], ['Find a place', percent((100 * landing(s)) / rate(s))], 'Only those that find room in a pen bring wool.']
    return ['Sheep', ['Landing', per(landing(s) * MANY)], ['Pens full', `${s.pens.filter((_, i) => filled(s, i)).length}/${PENS}`], ...(s.halves ? ['Nobody knows for sure until they are counted.'] : [])]
  },
  gauge(id) {
    if (id === 'halve') return ['Room', room, fmt]
    if (id === 'flock' || id === 'throng' || id === 'gap') return ['They jump', rate, per]
    if (id === 'focus') return ['Find a place', (s) => (100 * landing(s)) / rate(s), percent]
    return null
  },
}
