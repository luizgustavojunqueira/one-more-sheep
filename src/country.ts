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
  moved?: { from: number; to: number; n: number } // the sheep on the last train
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
  { id: 'road', name: 'Drove road', effect: 'New counties start with a small flock, and sheep settle them three times as fast', wool: 15e3, at: 2 },
  { id: 'fair', name: 'Wool fair', effect: 'Every village sends its wool to the fair at your house, where it sells for double', wool: 60e3, at: 4 },
  { id: 'barns', name: 'Lambing season', effect: 'Lambing barns never stop, even when the county is full. Their lambs walk to the emptiest county', wool: 160e3, at: 6 },
  { id: 'guild', name: 'Wool guild', effect: 'Weaving mills next door to each other join up. Each link makes both weave 75% more', wool: 0, sheep: 20e3, at: 6, not: 'coop' },
  { id: 'coop', name: 'Dairy co-op', effect: 'Creameries make double, and feed the lambing barns next door. Each one gives a barn 75% more lambs', wool: 0, sheep: 20e3, at: 6, not: 'guild' },
  { id: 'creamery', name: 'Cheese caves', effect: 'Three times the cheese', wool: 450e3, at: 8 },
  { id: 'dye', name: 'Dye works', effect: 'Coloured wool. Weaving mills give twice as much', wool: 1.1e6, at: 9 },
  { id: 'rail', name: 'Railway', effect: 'The merchant comes by train, pays double without a click, and takes sheep to the emptiest county', wool: 250e3, at: 5 },
  { id: 'double', name: 'Second building', effect: 'Every village gets a second building right away. Change the ones you like', wool: 0, sheep: 60e3, at: 11, not: 'grand' },
  { id: 'grand', name: 'Master builders', effect: 'Every building does 50% more', wool: 0, sheep: 60e3, at: 11, not: 'double' },
]

export function newCountry(day: number, wool: number): Country {
  const owned = seats.map((_, i) => i === 0 || (day > 2 && i < KEPT)), flock = seats.map((_, i) => (i === 0 ? 1000 : owned[i] ? Math.round(CAPS[i] * 0.4) : 0))
  return { day, time: 0, wool, upgrades: [], cheese: 0, gangs: 0, owned, flock, works: seats.map(() => []), fresh: seats.map(() => 0), last: '', cart: 25, trips: 0 }
}

/** How much a building multiplies what its county makes. */
export const strength = (s: Country) => (has(s, 'grand') ? 4.5 : 3)
const works = (s: Country, i: number, w: Work) => (s.fresh[i] > 0 ? false : s.works[i].includes(w))
/** Counties next door that have the same kind of building, for the mills of the guild, or a creamery, for the barns of the co-op. */
export const links = (s: Country, i: number, w: Work) => NEXT[i].reduce((n, j) => n + (s.owned[j] && works(s, j, w) ? 1 : 0), 0)
export const GANGS = 4, STAY = 12
/** The counties the gangs go round: the ones that make the most wool, two for each gang. */
const round = (s: Country) => s.flock.map((_, i) => [s.owned[i] ? yieldIn(s, i) : -1, i]).filter(([n]) => n >= 0).sort((a, b) => b[0] - a[0]).slice(0, s.gangs * 2)
/** Where each gang is shearing, a few seconds in each county and never two in the same one. */
export function gangsAt(s: Country, later = 0) {
  const best = round(s)
  return Array.from({ length: s.gangs }, (_, k) => (best.length ? best[(Math.floor((k * best.length) / s.gangs) + Math.floor(s.time / STAY) + later) % best.length][1] : 0))
}
/** How much a visit is worth. They learn from each other, so every new gang makes all of them better. */
export const shears = (s: Country) => 2 + s.gangs
/** How many times over a mill makes more wool, or a barn more lambs, with everything that helps it. */
export const boost = (s: Country, i: number, w: Work) => strength(s) * (w === 'mill' ? (has(s, 'dye') ? 2 : 1) * (has(s, 'guild') ? 1 + links(s, i, 'mill') * 0.75 : 1) : has(s, 'coop') ? 1 + links(s, i, 'creamery') * 0.75 : 1)
const yieldIn = (s: Country, i: number) => s.flock[i] * BASE * (works(s, i, 'mill') ? boost(s, i, 'mill') : 1) *
  (has(s, 'fair') ? 2 : 1) * (s.day > 2 ? 3 : 1)
/** `at` is where the gangs are, for whoever asks about every county at once. */
export const woolIn = (s: Country, i: number, at = gangsAt(s)) => yieldIn(s, i) * (at.includes(i) ? shears(s) : 1)
const BASE = 0.09
export const lambsIn = (s: Country, i: number) =>
  s.flock[i] >= CAPS[i] && !sends(s, i) ? 0 : BIRTHS * (works(s, i, 'barn') ? boost(s, i, 'barn') : 1) * (has(s, 'barns') ? 2 : 1) * (s.day > 2 ? 2 : 1) *
    // With no border left to wait for, the flock fills the land four times as fast.
    (s.owned.every(Boolean) ? 4 : 1) * s.flock[i] * Math.max(sends(s, i) ? 0.6 : 0, 1 - s.flock[i] / (CAPS[i] * 1.1))
/** Whether the lambs of this county go elsewhere. */
export const sends = (s: Country, i: number) => has(s, 'barns') && works(s, i, 'barn') && emptiest(s) !== i && emptiest(s) >= 0
/** The county with the most room to spare for its size, or -1 when all are full. */
export function emptiest(s: Country) {
  let best = -1, least = 0.98
  for (let i = 0; i < COUNT; i++) if (s.owned[i] && s.flock[i] / CAPS[i] < least) { least = s.flock[i] / CAPS[i]; best = i }
  return best
}
const BIRTHS = 0.0026
export const cheeseIn = (s: Country, i: number) => (works(s, i, 'creamery') ? s.flock[i] * 0.003 * (strength(s) / 3) * (has(s, 'creamery') ? 3 : 1) * (has(s, 'coop') ? 2 : 1) : 0)
const sum = (s: Country, of: (s: Country, i: number) => number) => CAPS.reduce((t, _, i) => t + (s.owned[i] ? of(s, i) : 0), 0)
export const woolRate = (s: Country) => { const at = gangsAt(s); return sum(s, (s, i) => woolIn(s, i, at)) }
/** What it comes to over a whole round of the gangs, wherever they happen to be now. */
const woolMean = (s: Country) => { const best = s.gangs ? round(s) : []; return sum(s, yieldIn) + best.reduce((t, [n]) => t + n, 0) * (shears(s) - 1) * Math.min(1, s.gangs / best.length || 0) }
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
  if (has(s, 'rail')) {
    // From the largest flock to where there is most room.
    const to = emptiest(s), from = s.flock.reduce((b, n, i) => (n > s.flock[b] ? i : b), 0)
    if (to >= 0 && to !== from) { const n = Math.min(s.flock[from] * 0.2, (CAPS[to] - s.flock[to]) * 0.6); s.flock[from] -= n; s.flock[to] += n; s.moved = { from, to, n } }
  }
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
  if (s.cart < 0 && has(s, 'rail') && s.cart < -CART_SECONDS / 2) sell(s)
  else if (s.cart < -CART_SECONDS) { s.cart = CART_EVERY; s.trips++ }
  const flow = new Array(COUNT).fill(0), bare = has(s, 'barns') ? emptiest(s) : -1, pace = Math.min(0.12, drift(s) * dt)
  for (let i = 0; i < COUNT; i++) {
    if (!s.owned[i]) continue
    s.fresh[i] = Math.max(0, s.fresh[i] - dt)
    flow[bare >= 0 && works(s, i, 'barn') ? bare : i] += lambsIn(s, i) * dt
    // From crowded grass to empty grass, county by county.
    for (const j of NEXT[i]) if (j > i && s.owned[j]) {
      const n = (s.flock[i] / CAPS[i] - s.flock[j] / CAPS[j]) * Math.min(CAPS[i], CAPS[j]) * pace
      flow[i] -= n; flow[j] += n
    }
  }
  for (let i = 0; i < COUNT; i++) s.flock[i] = Math.max(0, Math.min(CAPS[i], s.flock[i] + flow[i]))
}

/** What a purchase does on the spot, so that it is felt at once. */
function gift(s: Country, id: string) {
  if (id === 'rail') s.cart = -0.01
  if (id === 'double') for (let i = 0; i < COUNT; i++) if (s.owned[i] && s.works[i].length === 1) {
    // Whatever the country has least of.
    const rest = WORKS.filter((w) => !s.works[i].includes(w)), n = (w: Work) => s.works.filter((l) => l.includes(w)).length
    s.works[i] = [...s.works[i], n(rest[0]) <= n(rest[1]) ? rest[0] : rest[1]]
  }
}

const held = (s: Country) => s.owned.filter(Boolean).length
export const onSale = (s: Country, i: number) => !s.owned[i] && NEXT[i].some((j) => s.owned[j])

function offers(s: Country): Offer<Country>[] {
  const list: Offer<Country>[] = [], n = held(s)
  for (let i = 1; i < COUNT; i++) if (onSale(s, i)) list.push({
    id: `county${i}`, place: true, name: NAMES[i], line: (s.day > 2 ? LATER : LINES)[n], effect: '',
    wool: Math.round(CAPS[i] * (i === 1 ? 2 : i < 6 ? 2 : 14.4 * (s.day > 2 ? 1.8 : 1)) * 1.12 ** i), cheese: i < 5 ? 0 : Math.round(CAPS[i] * Math.min(0.07, 0.01 + (i - 5) * 0.01) * (s.day > 2 ? 0.4 : 1)),
    buy: (s) => { s.owned[i] = true; if (s.last) s.works[i] = [s.last]; if (has(s, 'road')) s.flock[i] = CAPS[i] * 0.06 },
  })
  // Five signs at a time. More than that and nobody can read the map.
  list.sort((a, b) => a.wool - b.wool).splice(5)
  if (n >= 3 && s.gangs < Math.min(GANGS, n)) list.push({
    id: 'drover', name: 'Shearing gang', effect: 'A wagon that goes from village to village. The county it is in gives three times the wool, and one more for each other gang', have: s.gangs, wool: Math.round(30e3 * 9 ** s.gangs), cheese: 0, buy: (s) => { s.gangs++ },
  })
  list.push(...upgradeOffers(s, UPGRADES, n, gift))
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
    if (id === 'fair' || id === 'guild' || id === 'dye') return ['Wool', woolMean, per]
    if (id === 'drover') return ['Wool, on average', woolMean, per]
    if (id === 'barns') return ['Lambs', (s) => lambs(s), per]
    if (id === 'creamery' || id === 'coop') return ['Cheese', (s) => cheeseMade(s), per]
    if (id === 'rail') return ['The merchant pays', (s) => load(s), fmt]
    if (id.startsWith('county')) return ['Room', (s) => room(s), fmt]
    return null
  },
}
