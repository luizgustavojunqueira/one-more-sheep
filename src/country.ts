// The second act. One flock that spreads by itself over every county you buy. You decide what each village becomes.
import { fmt, has, hash, noise, per, upgradeOffers, type Act, type Base, type Offer, type Upgrade } from './act.ts'

export type Work = 'mill' | 'barn' | 'creamery'
export const WORKS: Work[] = ['mill', 'barn', 'creamery']
export interface Country extends Base {
  cheese: number
  gangs: number
  owned: boolean[]
  flock: number[]
  works: Work[][] // what each village has been turned into
  fresh: number[] // seconds until a new building is ready
  last: Work | '' // the latest choice, which new counties copy
  cart: number // seconds until the merchant comes, or below 0 while they cross the country
  trips: number
}

export const NAMES = ['Home', 'Shepton', 'Hurdlow', 'Wetherfold', 'Lambourne', 'Tupholme', 'Ramsey', 'Ewhurst', 'Cotswick', 'Hoggett',
  'Dipford', 'Romney', 'Bleatham', 'Cheviot', 'Woolston', 'Suffield', 'Hushaby', 'Dozemary', 'Noddingham', 'Drowsley', 'Yawnton', 'Quilting', 'Slumber', 'Wakeham']
export const COUNT = NAMES.length
const LINES: Record<number, string> = {
  2: 'The bus no longer stops here.',
  7: 'All the signposts point to the farm.',
  12: 'The capital has asked how many.',
  17: 'The capital has stopped asking.',
  23: 'The last train out was full of sheep.',
}
const LATER: Record<number, string> = {
  7: 'The bus came back. Nobody was driving.',
  12: 'The capital has started counting.',
  17: 'The capital has lost count, and starts again.',
  23: 'The last train is still leaving.',
}
/** On the third day some of the country is there from the start. */
const KEPT = 5

// The map lives on a plane about 3.2 wide and 2 tall.
const inside = (x: number, y: number) => (x / 1.55) ** 2 + (y / 0.95) ** 2 < 0.72 + noise(x * 2.4 + 9, y * 2.4 + 4) * 0.5
const seats: [number, number][] = []
for (let i = 0, k = 0; i < COUNT; i++) {
  // Best of many tries, so counties come out at similar sizes.
  let best: [number, number] = [0, 0], far = -1
  for (let t = 0; t < 60; t++) {
    const x = (hash(k, 5) - 0.5) * 2.8, y = (hash(k++, 11) - 0.5) * 1.7
    if (!inside(x * 1.08, y * 1.08)) continue
    const d = Math.min(9, ...seats.map(([a, b]) => Math.hypot(a - x, b - y)))
    if (d > far) { far = d; best = [x, y] }
  }
  seats.push(best)
}
seats.sort((a, b) => Math.hypot(a[0] + 0.35, a[1] - 0.1) - Math.hypot(b[0] + 0.35, b[1] - 0.1))
export const SEATS = seats

/** County at a point of the map, or -1 for the sea. */
export function countyAt(x: number, y: number) {
  if (!inside(x, y)) return -1
  const u = x + (noise(x * 7, y * 7) - 0.5) * 0.16, v = y + (noise(x * 7 + 40, y * 7) - 0.5) * 0.16
  let best = 0, near = 99
  for (let i = 0; i < COUNT; i++) { const d = (seats[i][0] - u) ** 2 + (seats[i][1] - v) ** 2; if (d < near) { near = d; best = i } }
  return best
}

export const NEXT: number[][] = seats.map(() => [])
{
  const step = 0.02, shared = new Map<string, number>()
  for (let y = -1.2; y < 1.2; y += step) for (let x = -1.8; x < 1.8; x += step) {
    const a = countyAt(x, y)
    for (const b of [countyAt(x + step, y), countyAt(x, y + step)]) if (a >= 0 && b >= 0 && a !== b) {
      const key = `${Math.min(a, b)},${Math.max(a, b)}`
      shared.set(key, (shared.get(key) ?? 0) + 1)
    }
  }
  for (const [key, n] of shared) if (n > 2) { const [a, b] = key.split(',').map(Number); NEXT[a].push(b); NEXT[b].push(a) }
}

export const CAPS = seats.map((_, i) => Math.round(4 * 1.45 ** i) * 1000)
export const TOTAL = CAPS.reduce((a, b) => a + b)
export const CART_SECONDS = 24
const CART_EVERY = 45
const BUILD_SECONDS = 12

const UPGRADES: Upgrade[] = [
  { id: 'road', name: 'Drove road', effect: 'Sheep settle new counties three times as fast', wool: 15e3, at: 2 },
  { id: 'fair', name: 'Wool fair', effect: 'Wool sells for double', wool: 60e3, at: 4 },
  { id: 'barns', name: 'Lambing season', effect: 'Twice as many lambs', wool: 160e3, at: 6 },
  { id: 'guild', name: 'Wool guild', effect: 'Wool sells for double, and new counties cost a third of the cheese', wool: 0, sheep: 20e3, at: 6, not: 'coop' },
  { id: 'coop', name: 'Dairy co-op', effect: 'Three times the cheese and 40% more lambs', wool: 0, sheep: 20e3, at: 6, not: 'guild' },
  { id: 'creamery', name: 'Cheese caves', effect: 'Three times the cheese', wool: 450e3, at: 8 },
  { id: 'dye', name: 'Dye works', effect: 'Weaving mills give twice as much', wool: 1.1e6, at: 9 },
  { id: 'vets', name: 'Village vets', effect: 'Lambing barns give twice as many', wool: 5e6, at: 12 },
  { id: 'rail', name: 'Railway', effect: 'The merchant comes by train and pays twice as much', wool: 250e3, at: 5 },
  { id: 'double', name: 'Second building', effect: 'Every village fits two different buildings', wool: 0, sheep: 60e3, at: 11, not: 'grand' },
  { id: 'grand', name: 'Master builders', effect: 'Every building does 50% more', wool: 0, sheep: 60e3, at: 11, not: 'double' },
  { id: 'mill', name: 'Steam power', effect: 'Wool sells for double', wool: 8e6, at: 13, needs: 'fair' },
  { id: 'trains', name: 'Night trains', effect: 'The merchant pays on every trip, without a click', wool: 1.5e6, at: 9, needs: 'rail' },
]

export function newCountry(day: number, wool: number): Country {
  const owned = seats.map((_, i) => i === 0 || (day > 2 && i < KEPT)), flock = seats.map((_, i) => (i === 0 ? 1000 : owned[i] ? Math.round(CAPS[i] * 0.4) : 0))
  return { day, time: 0, wool, upgrades: [], cheese: 0, gangs: 0, owned, flock, works: seats.map(() => []), fresh: seats.map(() => 0), last: '', cart: 25, trips: 0 }
}

/** How much a building multiplies what its county makes. */
export const strength = (s: Country) => (has(s, 'grand') ? 4.5 : 3)
const works = (s: Country, i: number, w: Work) => (s.fresh[i] > 0 ? false : s.works[i].includes(w))
export const woolIn = (s: Country, i: number) => s.flock[i] * BASE * (works(s, i, 'mill') ? strength(s) * (has(s, 'dye') ? 2 : 1) : 1) *
  (has(s, 'fair') ? 2 : 1) * (has(s, 'mill') ? 2 : 1) * (has(s, 'guild') ? 2 : 1) * 1.15 ** s.gangs * (s.day > 2 ? 3 : 1)
const BASE = 0.072
export const lambsIn = (s: Country, i: number) =>
  s.flock[i] >= CAPS[i] ? 0 : BIRTHS * (works(s, i, 'barn') ? strength(s) * (has(s, 'vets') ? 2 : 1) : 1) * (has(s, 'coop') ? 1.4 : 1) * (has(s, 'barns') ? 2 : 1) * (s.day > 2 ? 2 : 1) *
    // With no border left to wait for, the flock fills the land four times as fast.
    (s.owned.every(Boolean) ? 4 : 1) * s.flock[i] * Math.max(0, 1 - s.flock[i] / (CAPS[i] * 1.1))
const BIRTHS = 0.0025
export const cheeseIn = (s: Country, i: number) => (works(s, i, 'creamery') ? s.flock[i] * 0.003 * (strength(s) / 3) * (has(s, 'creamery') ? 3 : 1) * (has(s, 'coop') ? 3 : 1) : 0)
const sum = (s: Country, of: (s: Country, i: number) => number) => CAPS.reduce((t, _, i) => t + (s.owned[i] ? of(s, i) : 0), 0)
export const woolRate = (s: Country) => sum(s, woolIn)
export const lambs = (s: Country) => sum(s, lambsIn)
const cheeseMade = (s: Country) => sum(s, cheeseIn)

export const places = (s: Country) => (has(s, 'double') ? 2 : 1)
/** Turns a village into something else, or back into a village. It costs nothing but the time to build. */
export function build(s: Country, i: number, w: Work) {
  if (!s.owned[i]) return
  const now = s.works[i]
  if (now.includes(w)) s.works[i] = now.filter((x) => x !== w)
  else { s.works[i] = [...now, w].slice(-places(s)); s.last = w; s.fresh[i] = BUILD_SECONDS }
}
export const buildLeft = (s: Country, i: number) => s.fresh[i] / BUILD_SECONDS

/** What the merchant pays for a load. */
export const load = (s: Country) => Math.max(400, woolRate(s) * 25 * (has(s, 'rail') ? 2 : 1))
export function sell(s: Country) {
  if (s.cart >= 0) return 0
  const got = load(s)
  s.wool += got
  s.cart = CART_EVERY
  s.trips++
  return got
}

const drift = (s: Country) => (has(s, 'road') ? 0.06 : 0.02)
/** Sheep a second that walk in from the counties next door, or out to them when it is below zero. */
export const movingIn = (s: Country, i: number) => NEXT[i].reduce((t, j) => t + (s.owned[j] ? (s.flock[j] / CAPS[j] - s.flock[i] / CAPS[i]) * Math.min(CAPS[i], CAPS[j]) * drift(s) : 0), 0)

function tick(s: Country, dt: number) {
  s.time += dt
  s.wool += woolRate(s) * dt
  s.cheese += cheeseMade(s) * dt
  s.cart -= dt
  if (s.cart < 0 && has(s, 'trains') && s.cart < -CART_SECONDS / 2) sell(s)
  else if (s.cart < -CART_SECONDS) { s.cart = CART_EVERY; s.trips++ }
  const flow = new Array(COUNT).fill(0), pace = Math.min(0.12, drift(s) * dt)
  for (let i = 0; i < COUNT; i++) {
    if (!s.owned[i]) continue
    s.fresh[i] = Math.max(0, s.fresh[i] - dt)
    flow[i] += lambsIn(s, i) * dt
    // From crowded grass to empty grass, county by county.
    for (const j of NEXT[i]) if (j > i && s.owned[j]) {
      const n = (s.flock[i] / CAPS[i] - s.flock[j] / CAPS[j]) * Math.min(CAPS[i], CAPS[j]) * pace
      flow[i] -= n; flow[j] += n
    }
  }
  for (let i = 0; i < COUNT; i++) s.flock[i] = Math.max(0, Math.min(CAPS[i], s.flock[i] + flow[i]))
}

const held = (s: Country) => s.owned.filter(Boolean).length
export const onSale = (s: Country, i: number) => !s.owned[i] && NEXT[i].some((j) => s.owned[j])

function offers(s: Country): Offer<Country>[] {
  const list: Offer<Country>[] = [], n = held(s)
  for (let i = 1; i < COUNT; i++) if (onSale(s, i)) list.push({
    id: `county${i}`, place: true, name: NAMES[i], line: (s.day > 2 ? LATER : LINES)[n], effect: '',
    wool: Math.round(CAPS[i] * (i === 1 ? 2 : i < 6 ? 2 : 4.4) * 1.16 ** i), cheese: i < 5 ? 0 : Math.round(CAPS[i] * Math.min(0.07, 0.01 + (i - 5) * 0.01) * (has(s, 'guild') ? 1 / 3 : 1)),
    buy: (s) => { s.owned[i] = true; if (s.last) s.works[i] = [s.last] },
  })
  // Five signs at a time. More than that and nobody can read the map.
  list.sort((a, b) => a.wool - b.wool).splice(5)
  if (n >= 3 && s.gangs < 12) list.push({
    id: 'drover', name: 'Shearing gang', effect: 'Every county gives 15% more wool', wool: Math.round(30e3 * 3 ** s.gangs), cheese: 0, buy: (s) => { s.gangs++ },
  })
  list.push(...upgradeOffers(s, UPGRADES, n))
  return list
}

const total = (s: Country) => s.flock.reduce((a, b) => a + b, 0)
const room = (s: Country) => CAPS.reduce((t, c, i) => t + (s.owned[i] ? c : 0), 0)

export const country: Act<Country> = {
  tick, offers, lambs, room,
  sheep: total,
  cheese: (s) => s.cheese,
  payCheese: (s, n) => { s.cheese -= n },
  // Every county gives its share, and none is emptied.
  spare: (s) => total(s) * 0.6,
  paySheep(s, n) { const keep = 1 - n / total(s); s.flock = s.flock.map((f) => f * keep) },
  cheeseRate: cheeseMade,
  progress: (s) => held(s) / COUNT,
  done: (s) => s.owned.every(Boolean) && total(s) >= TOTAL * 0.97,
  about(s, stat) {
    if (stat === 'wool') return ['Wool', ['The country brings in', per(woolRate(s))], ['The merchant pays', fmt(load(s))]]
    if (stat === 'sheep') return ['Sheep', ['Lambs', per(lambs(s))], ['Counties', `${held(s)}/${COUNT}`]]
    return ['Cheese', 'It buys new counties.', ['The creameries make', per(cheeseMade(s))], ...(cheeseMade(s) ? [] : ['Made in counties with a creamery.'])]
  },
  also: (id) => (id === 'coop' ? ['Lambs', (s) => lambs(s), per] : null),
  gauge(id) {
    if (id === 'fair' || id === 'mill' || id === 'guild' || id === 'dye' || id === 'drover') return ['Wool', (s) => woolRate(s), per]
    if (id === 'barns' || id === 'vets') return ['Lambs', (s) => lambs(s), per]
    if (id === 'creamery' || id === 'coop') return ['Cheese', (s) => cheeseMade(s), per]
    if (id === 'trains') return ['Each trip', (s) => (has(s, 'trains') ? load(s) : 0), fmt]
    if (id === 'rail') return ['The merchant pays', (s) => load(s), fmt]
    if (id.startsWith('county')) return ['Room', (s) => room(s), fmt]
    return null
  },
}
