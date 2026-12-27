// The second act on the way down: inside whoever is asleep. The heart sends a flock at every beat, and each moves on by one
// stretch of vein a beat. The player never moves a sheep, only turns the gates, and so decides which part fills up. No DOM.
import { fmt, halving, has, level, NO_CHEESE, per, upgradeOffers, type Act, type Base, type Offer, type Upgrade } from './act.ts'

export const LAST = 4, TALL = 1.32, HEAD = 0.13
/** Sheep that each one counted here stands for. */
export const MANY = 40
export interface Part { id: string; name: string; gift: string; x: number; y: number; big: number }
/** Eight parts, two at the end of each of the last four gates. Each helps for as long as it is full. */
export const PARTS: Part[] = [
  { id: 'brain', name: 'Brain', gift: 'Everything costs a third less', x: 0.36, y: 0.09, big: 1.2 },
  { id: 'ear', name: 'Ear', gift: 'Every third beat counts twice', x: 0.68, y: 0.12, big: 0.6 },
  { id: 'lungs', name: 'Lungs', gift: 'The heart beats 60% faster', x: 0.67, y: 0.47, big: 1.5 },
  { id: 'hand', name: 'Hand', gift: 'Keeps away the white dog, which lies down in a vein and lets nobody past', x: 0.92, y: 0.66, big: 0.8 },
  { id: 'liver', name: 'Liver', gift: 'Whoever finds a part full goes to the one next to it', x: 0.33, y: 0.74, big: 1.2 },
  { id: 'stomach', name: 'Stomach', gift: 'Wool pays double', x: 0.3, y: 0.44, big: 1.6 },
  { id: 'left', name: 'Left foot', gift: 'Each beat sends 40% more', x: 0.33, y: 1.18, big: 1 },
  { id: 'right', name: 'Right foot', gift: 'Each beat sends 40% more', x: 0.69, y: 1.18, big: 1 },
]
/** Gates 0 to 6, the first one being the heart. Gate g leads to gates 2g+1 and 2g+2, and the last four to the parts. */
export const GATES = [[0.5, 0.42], [0.5, 0.29], [0.5, 0.62], [0.52, 0.19], [0.76, 0.33], [0.34, 0.59], [0.51, 0.88]]
export const spot = (n: number) => (n < 7 ? GATES[n] : [PARTS[n - 7].x, PARTS[n - 7].y])

export interface Flock { from: number; to: number; n: number }
export interface Body extends Base {
  full: number[] // sheep in each part
  gates: number[] // 0 or 1 for each
  halves: number; pump: number; pulse: number
  flocks: Flock[]
  beat: number // how far along the present beat is, from 0 to 1
  beats: number
  dog: { at: number; left: number } | null // which stretch it lies on, named after where that leads
  due: number // seconds until it comes back
}
export const newBody = (day: number): Body => ({ day, time: 0, wool: 0, upgrades: [], full: PARTS.map(() => 0), gates: GATES.map(() => 0), halves: 0, pump: 0, pulse: 0, flocks: [], beat: 0, beats: 0, dog: null, due: 60 })

export const cap = (s: Pick<Body, 'halves'>, i: number) => Math.round(60 * PARTS[i].big) * 4 ** s.halves
export const filled = (s: Body, i: number) => s.full[i] >= cap(s, i) - 0.5
export const all = (s: Body) => PARTS.every((_, i) => filled(s, i))
const gift = (s: Body, id: string) => filled(s, PARTS.findIndex((p) => p.id === id))
export const batch = (s: Body) => 2 * 2.2 ** s.halves * 1.3 ** s.pump * (gift(s, 'left') ? 1.4 : 1) * (gift(s, 'right') ? 1.4 : 1) * (has(s, 'strong') ? 1.7 : 1)
export const beatEvery = (s: Body) => (1.5 * 0.9 ** s.pulse) / (gift(s, 'lungs') ? 1.6 : 1)
/** Where whoever passes a gate now would end up. */
export function leads(s: Body, gate = 0) { let n = gate; while (n < 7) n = n * 2 + 1 + s.gates[n]; return n - 7 }
export const turn = (s: Body, g: number) => { s.gates[g] = 1 - s.gates[g] }
export const shoo = (s: Body) => { if (!s.dog) return false; s.dog = null; s.due = 45; return true }
/** Turns every gate on the way to a part. */
export function aim(s: Body, part: number) { for (let n = part + 7; n > 0; n = (n - 1) >> 1) s.gates[(n - 1) >> 1] = (n - 1) % 2 }

const neighbour = (i: number) => i ^ 1
export const pay = (s: Body) => gift(s, 'stomach') ? 2 : 1
/** Turns one gate that leads to nothing but full parts, for the valves. */
function valve(s: Body) {
  const open = (n: number): boolean => (n < 7 ? open(n * 2 + 1) || open(n * 2 + 2) : !filled(s, n - 7))
  for (let g = 0; g < 7; g++) if (!open(g * 2 + 1 + s.gates[g]) && open(g * 2 + 2 - s.gates[g])) { turn(s, g); return }
}
function pulse(s: Body) {
  s.beats++
  const next: Flock[] = []
  for (const f of s.flocks) {
    if (f.to >= 7) {
      let i = f.to - 7, left = f.n
      for (const j of gift(s, 'liver') ? [i, neighbour(i)] : [i]) { i = j; const got = Math.min(left, cap(s, i) - s.full[i]); if (got > 0) { s.full[i] += got; left -= got; s.wool += got * pay(s) } }
      continue
    }
    const to = f.to * 2 + 1 + s.gates[f.to]
    // Nobody walks past the white dog.
    if (s.dog?.at === to) continue
    next.push({ from: f.to, to, n: f.n })
  }
  const n = batch(s) * (gift(s, 'ear') && s.beats % 3 === 0 ? 2 : 1), first = 1 + s.gates[0]
  for (const to of has(s, 'both') ? [first, 3 - first] : [first]) if (s.dog?.at !== to) next.push({ from: 0, to, n })
  s.flocks = next
  if (has(s, 'valves')) valve(s)
}
function tick(s: Body, dt: number) {
  s.time += dt
  s.beat += dt / beatEvery(s)
  while (s.beat >= 1) { s.beat--; pulse(s) }
  if (s.dog) { if (gift(s, 'hand') || (s.dog.left -= dt) < 0) shoo(s) }
  // It lies down where they are going.
  else if ((s.due -= dt) < 0) { const way: number[] = []; for (let n = 0; n < 7;) { n = n * 2 + 1 + s.gates[n]; way.push(n) } s.dog = { at: way[Math.floor(Math.random() * way.length)], left: 14 } }
}

export const UPGRADES: Upgrade[] = [
  { id: 'valves', name: 'Valves', effect: 'A gate that leads only to full parts turns by itself', wool: 700, at: 1 },
  { id: 'both', name: 'Both sides', effect: 'Each beat sends a flock up and another one down', wool: 0, sheep: 60 * MANY, at: 1, not: 'strong' },
  { id: 'strong', name: 'Strong heart', effect: 'Each beat sends 70% more, all of them where you want', wool: 0, sheep: 60 * MANY, at: 1, not: 'both' },
]
const sum = (s: Body) => s.full.reduce((a, b) => a + b, 0), room = (s: Pick<Body, 'halves'>) => PARTS.reduce((t, _, i) => t + cap(s, i), 0)
/** What fits at the smallest size. */
export const TOTAL = room({ halves: LAST }) * MANY
const sheep = (s: Body) => Math.floor(sum(s) + 1e-6) * MANY
/** Sheep that find room, a second, with the gates as they are. */
export function landing(s: Body) {
  const goes = [leads(s, 1 + s.gates[0]), ...(has(s, 'both') ? [leads(s, 2 - s.gates[0])] : [])]
  return goes.reduce((t, i) => t + (!filled(s, i) || (gift(s, 'liver') && !filled(s, neighbour(i))) ? 1 : 0), 0) * batch(s) * (gift(s, 'ear') ? 4 / 3 : 1) / beatEvery(s)
}
function offers(s: Body): Offer<Body>[] {
  const list: Offer<Body>[] = [], k = gift(s, 'brain') ? 2 / 3 : 1, price = (n: number) => Math.round(n * k)
  if (s.halves < LAST) list.push(halving('Cut in half', 'Each sheep becomes two smaller ones, and four times as many fit', all(s) ? null : PARTS.filter((_, i) => filled(s, i)).length / PARTS.length, 'All eight parts have to be full first', (s) => { s.full = s.full.map((n) => n * 2); s.halves++ }))
  list.push(...level(s, 'pump', 12, { name: 'Larger flocks', effect: 'Each beat sends more sheep', wool: price(70 * 2.6 ** s.pump) }))
  list.push(...level(s, 'pulse', 8, { name: 'Bad dream', effect: 'The heart beats faster', wool: price(120 * 2.9 ** s.pulse) }))
  list.push(...upgradeOffers(s, UPGRADES, s.halves).map((o) => ({ ...o, wool: price(o.wool) })))
  return list
}
export const body: Act<Body> = {
  tick, offers, sheep, earns: (s) => landing(s) * pay(s),
  room: (s) => room(s) * MANY, ...NO_CHEESE,
  spare: (s) => sheep(s) * 0.9, paySheep(s, n) { const k = Math.max(0, 1 - n / Math.max(1, sheep(s))); s.full = s.full.map((v) => v * k) },
  lambs: (s) => landing(s) * MANY,
  done: (s) => s.halves === LAST && all(s),
  progress: (s) => (s.halves + sum(s) / room(s)) / (LAST + 1),
  about(s, stat) {
    if (stat === 'wool') return ['Wool', ['Coming in', per(landing(s) * pay(s))], 'Each sheep that finds room in a part brings wool.']
    return ['Sheep', ['Arriving', per(landing(s) * MANY)], ['Parts full', `${PARTS.filter((_, i) => filled(s, i)).length}/${PARTS.length}`]]
  },
  gauge(id) {
    if (id === 'halve') return ['Room', (s) => room(s) * MANY, fmt]
    if (id === 'pump' || id === 'strong') return ['On each beat', (s) => batch(s) * MANY, fmt]
    if (id === 'pulse') return ['Beats a minute', (s) => 60 / beatEvery(s), fmt]
    return null
  },
}
