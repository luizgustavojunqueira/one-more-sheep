// The third act. One flock in Europe, and six continents to take. You push it along, choose which city to storm, and where to sail next.
import { fill, fmt, has, hash, NO_CHEESE, per, upgradeOffers, type Act, type Base, type Offer, type Upgrade, secs } from './act.ts'
import { TOTAL as COUNTRY } from './country.ts'
import { EARTH } from './earth.ts'

export const COLS = EARTH[0].length, ROWS = EARTH.length, CELLS = COLS * ROWS
/** What fits in a cell, and how many times more once South America has taught them to pile up. */
const PER_CELL = COUNTRY / 1.5, PILED = 1.5
export const FULL = CELLS * PER_CELL * PILED

export interface Sail { from: number; to: number; left: number; long: number }
/** Sheep on their way out of the flock, along these cells. */
export interface Move { way: number[]; load: number; left: number }
/** Sheep on their way into a city, and some of the cells they came from. */
export interface Raid { city: number; from: number[]; left: number }
export interface Planet extends Base {
  cover: number[] // 0 to 100 for each cell
  opened: number[] // continents they have sailed for, in order
  won: number[] // continents where every city has fallen, in order
  base: Record<number, number> // the one cell of each continent that is never spent
  quiet: number[] // cities that have fallen, in order
  pushes: number // ready to use, with the fraction being the next one
  moves: Move[]
  raids: Raid[]
  sails: Sail[]
  peak: number // the most cells ever held
  growth: number
  idle: number // since the flock last pushed by itself
}

export const LAND: string[] = [...EARTH.join('')]
const cellAt = (lon: number, lat: number) => {
  const x = Math.floor((((lon + 170 + 360) % 360) / 360) * COLS), y = Math.floor(((83 - lat) / 152) * ROWS)
  // Coastal cities may fall in the water at this scale, so take the nearest land.
  for (let r = 0; r < 4; r++) for (let j = y - r; j <= y + r; j++) for (let i = x - r; i <= x + r; i++)
    if (LAND[j * COLS + ((i + COLS) % COLS)] !== '.' && LAND[j * COLS + ((i + COLS) % COLS)] !== undefined) return j * COLS + ((i + COLS) % COLS)
  return 0
}
export const HOME = cellAt(-3, 54)
export const CITIES = new Map<number, string>(([
  ['Paris', 2, 47], ['Madrid', -4, 40], ['Rome', 13, 43], ['Berlin', 14, 52], ['Moscow', 38, 56], ['Istanbul', 30, 40], ['Cairo', 31, 29], ['Lagos', 5, 8],
  ['Nairobi', 37, -1], ['Cape Town', 20, -32], ['Tehran', 51, 34], ['Delhi', 77, 28], ['Mumbai', 75, 18], ['Bangkok', 101, 15], ['Beijing', 115, 39], ['Shanghai', 119, 31],
  ['Tokyo', 139, 36], ['Sydney', 149, -33], ['New York', -75, 42], ['Chicago', -89, 41], ['Los Angeles', -117, 36], ['Mexico City', -100, 20], ['Lima', -76, -11], ['Rio', -44, -21], ['Buenos Aires', -60, -35],
] as [string, number, number][]).map(([name, lon, lat]) => [cellAt(lon, lat), name]))


export const EUROPE = 0, AFRICA = 1, ASIA = 2, NORTH = 3, SOUTH = 4, OCEANIA = 5
export const PLACES = ['Europe', 'Africa', 'Asia', 'North America', 'South America', 'Oceania']
/** What each continent leaves the flock once its last city has fallen. */
export const GIFTS = ['Boats', 'The flock spreads 60% faster', 'Wool sells for double', 'Cities cost half as many sheep', '50% more sheep fit everywhere', 'Crossings cost half as many sheep, and at sea the flock spreads twice as fast']
/** The continent of each cell, or -1 for the sea and the far south. */
export const CONT = LAND.map((l, i) => {
  const lon = ((i % COLS + 0.5) / COLS) * 360 - 170, lat = 83 - ((Math.floor(i / COLS) + 0.5) / ROWS) * 152
  if (l === '.' || lat < -58) return -1
  if (lon < -30 || (l === 'i' && lon < -10)) return lat >= 8.5 ? NORTH : SOUTH
  if ((lon > 110 && lat < -9) || (lon > 129 && lat < 1)) return OCEANIA
  if (lon < 52 && (lat < 36 || (lat < 38 && lon < 12 && lon > -3)) && !(lon > 34 && lat > 12.5 && lat > 30 - (lon - 34) * 1.35)) return AFRICA
  if (lon < 60 && lat > 36 && !(lon > 31 && lat < 44) && !(lon > 48 && lat < 49)) return EUROPE
  return ASIA
})
/** Sheep it takes to walk into each city, in full cells. */
const WALLS: Record<string, number> = {
  Paris: 12, Madrid: 20, Rome: 26, Berlin: 34, Moscow: 50, Lagos: 26, Nairobi: 44, Cairo: 54, 'Cape Town': 44,
  Istanbul: 20, Tehran: 40, Delhi: 64, Mumbai: 56, Bangkok: 44, Beijing: 90, Shanghai: 76, Tokyo: 34,
  'Mexico City': 20, 'Los Angeles': 44, Chicago: 66, 'New York': 80, Lima: 18, Rio: 48, 'Buenos Aires': 40, Sydney: 28,
}
/** The same for each crossing after the first landing. */
const FARES = [50, 100, 160, 230, 320]
const DOGS = ['Berlin', 'Moscow', 'Nairobi', 'Tehran', 'Delhi', 'Beijing', 'Chicago']
export const guarded = (i: number) => DOGS.includes(CITIES.get(i)!)
export const BARK = 4 // how many cells away dogs are heard
export const citiesOf = (c: number) => [...CITIES.keys()].filter((i) => CONT[i] === c)

const at = (i: number, dx: number, dy: number) => {
  const y = Math.floor(i / COLS) + dy
  return y < 0 || y >= ROWS ? -1 : y * COLS + (((i % COLS) + dx + COLS) % COLS)
}
const apart = (a: number, b: number) => { const dx = Math.abs((a % COLS) - (b % COLS)); return Math.hypot(Math.min(dx, COLS - dx), Math.floor(a / COLS) - Math.floor(b / COLS)) }
const SIDES = LAND.map((_, i) => [at(i, 1, 0), at(i, -1, 0), at(i, 0, 1), at(i, 0, -1)].filter((j) => j >= 0))
export const RING = LAND.map((_, i) => [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => (dx || dy ? at(i, dx, dy) : -1))).filter((j) => j >= 0))
/** Next to each other on the same continent. */
const NEAR = RING.map((list, i) => (CONT[i] < 0 ? [] : list.filter((j) => CONT[j] === CONT[i])))
/** From an island to the closest shore of the same continent, and back. Only used once there are boats. */
export const FORDS = new Map<number, number[]>()
for (let c = 0; c < 6; c++) {
  const rest = new Set(LAND.map((_, i) => i).filter((i) => CONT[i] === c)), parts: number[][] = []
  for (const i of rest) { const part = [i]; rest.delete(i); for (const j of part) for (const n of NEAR[j]) if (rest.delete(n)) part.push(n); parts.push(part) }
  parts.sort((a, b) => b.length - a.length)
  const main = parts.shift()!
  while (parts.length) {
    let best: [number, number, number, number] = [Infinity, 0, 0, 0]
    parts.forEach((part, k) => { for (const i of part) for (const j of main) { const d = apart(i, j); if (d < best[0]) best = [d, i, j, k] } })
    const [, i, j, k] = best
    FORDS.set(i, [...(FORDS.get(i) ?? []), j]); FORDS.set(j, [...(FORDS.get(j) ?? []), i])
    main.push(...parts.splice(k, 1)[0])
  }
}
const HEARD = new Map([...CITIES.keys()].filter(guarded).map((c) => [c, LAND.map((_, i) => i).filter((i) => i !== c && CONT[i] === CONT[c] && apart(i, c) <= BARK)]))
const PACE = LAND.map((_, i) => 0.6 + hash(i, 77) * 0.8)

export const NEEDS: Record<string, [string, string, string]> = {
  f: ['Forest', 'axes', 'Needs axes'], d: ['Desert', 'wells', 'Needs wells'], i: ['Ice', 'coats', 'Needs coats'], '.': ['Sea', 'rafts', ''],
}
/** Whether sheep can live there at all. */
export const open = (s: Planet, i: number) =>
  LAND[i] === '.' ? has(s, 'rafts') : (LAND[i] === 'g' || has(s, NEEDS[LAND[i]][1])) && (CONT[i] < 0 ? has(s, 'rafts') : s.opened.includes(CONT[i])) && (!CITIES.has(i) || s.quiet.includes(i))
export const won = (s: Planet, c: number) => s.won.includes(c)

/** `after` is how many continents have to be won first. */
const UPGRADES: (Upgrade & { after?: number })[] = [
  { id: 'shove', name: 'Harder push', effect: 'A push goes twice as far and three times as wide', wool: 60e9, at: 0 },
  { id: 'axes', name: 'Axes', effect: 'Sheep can live where forests stood', wool: 260e9, at: 14 },
  { id: 'hooves', name: 'Long legs', effect: 'The flock spreads 50% faster', wool: 700e9, at: 30 },
  { id: 'bells', name: 'Quiet bells', effect: 'The dogs change sides: they stop barking and run ahead, so a push goes further', wool: 100e9, at: 10 },
  { id: 'wells', name: 'Wells', effect: 'Sheep can live in deserts', wool: 2.4e12, at: 0, after: 1 },
  { id: 'loom', name: 'Power looms', effect: 'Wool sells for double', wool: 5e12, at: 0, after: 1 },
  { id: 'rams', name: 'Battering rams', effect: 'Cities cost half the sheep', wool: 0, sheep: 50 * PER_CELL, at: 0, after: 2, not: 'tracks' },
  { id: 'tracks', name: 'Goat tracks', effect: 'You may sail on with one city still standing. The last city of a continent falls by itself once it is surrounded', wool: 0, sheep: 50 * PER_CELL, at: 0, after: 2, not: 'rams' },
  { id: 'lead', name: 'Bellwether', effect: 'On each continent, one sheep with a bell leads. The flock pushes forward and storms cities on its own, so you can rest', wool: 4e12, at: 0, after: 1 },
  { id: 'coats', name: 'Coats', effect: 'Knitted for sheep. Lets them live on ice', wool: 30e12, at: 0, after: 3 },
  { id: 'run', name: 'Stampede', effect: 'A push does not stop until it meets the sea, a wall or more sheep', wool: 14e12, at: 0, after: 2 },
  { id: 'rafts', name: 'Sea platforms', effect: 'Planks go out over the water from every coast, and the flock rushes across them', wool: 120e12, at: 0, after: 5 },
]

export function newPlanet(day: number, wool: number): Planet {
  const late = day > 3, cover: number[] = LAND.map((_, i) => (late && LAND[i] === 'g' && CONT[i] === EUROPE ? 100 : 0))
  // The whole country fits in Britain.
  if (!late) for (const i of [HOME, NEAR[HOME][0]]) cover[i] = 75
  return {
    day, time: 0, wool, cover, opened: [EUROPE], won: late ? [EUROPE] : [], base: { [EUROPE]: HOME }, quiet: late ? citiesOf(EUROPE) : [],
    pushes: 1, moves: [], raids: [], sails: [], peak: 0, growth: 0, idle: 0, upgrades: late ? ['shove', 'axes', 'hooves', 'wells'] : [],
  }
}

/** Those on the run count too, or every push would make the flock look smaller for a moment. */
function filled(s: Planet) {
  let t = 0
  for (const c of s.cover) t += c
  for (const m of s.moves) t += m.load
  return t / 100
}
/** Sheep in a full cell. */
const pile = (s: Planet) => PER_CELL * (won(s, SOUTH) ? PILED : 1)
export const spread = (s: Planet) => 1.2 * (won(s, AFRICA) ? 1.6 : 1) * (has(s, 'hooves') ? 1.5 : 1) * (s.day > 3 ? 1.2 : 1)
const value = (s: Planet) => 4.8 * (has(s, 'loom') ? 2 : 1) * (won(s, ASIA) ? 2 : 1) * (s.day > 3 ? 3 : 1)
export const woolRate = (s: Planet) => filled(s) * pile(s) * value(s)

export const MAX_PUSHES = 3, PUSH_EVERY = 2.5, MOVE_SECONDS = 0.7, RAID_SECONDS = 2.2
const reach = (s: Planet) => (has(s, 'run') ? 14 : (has(s, 'shove') ? 4 : 2) + (has(s, 'bells') ? 1 : 0))
const standing = (s: Planet, i: number) => CITIES.has(i) && !s.quiet.includes(i) && !s.raids.some((r) => r.city === i)

/** Over the planks they walk straight across the water. */
const ways = (s: Planet) => (has(s, 'rafts') ? SIDES : NEAR)
/** Every cell a push towards `to` would fill, from the edge of the flock outward. Null if there is no way there. */
export function aim(s: Planet, to: number): number[] | null {
  const sides = ways(s)
  if (to < 0 || !open(s, to) || s.cover[to] >= 60) return null
  const back = new Map([[to, -1]]), queue = [to]
  for (const i of queue) {
    if (s.cover[i] >= 60) {
      const way: number[] = []
      for (let c = back.get(i)!; c >= 0 && way.length < reach(s); c = back.get(c)!) way.push(c)
      return [i, ...way]
    }
    for (const n of sides[i]) if (!back.has(n) && open(s, n)) { back.set(n, i); queue.push(n) }
  }
  return null
}
/** Takes sheep out of the flock, whole cells at a time, starting from the closest ones. Says where from. */
function take(s: Planet, cells: number, from: number, cont = -1, keep = 0) {
  const list = s.cover.map((c, i) => i).filter((i) => s.cover[i] > keep && CONT[i] >= 0 && (cont < 0 || CONT[i] === cont) && s.base[CONT[i]] !== i && !CITIES.has(i)), far = new Map(list.map((i) => [i, apart(i, from)])), gone: number[] = []
  list.sort((a, b) => far.get(a)! - far.get(b)!)
  let left = cells * 100
  for (const i of list) {
    if (left <= 0) break
    const n = Math.min(left, s.cover[i] - keep)
    s.cover[i] -= n; left -= n; gone.push(i)
  }
  return { gone, got: cells * 100 - Math.max(0, left) }
}
/** Pushes the flock towards a place. They come from behind the edge, and grow back there. */
export function push(s: Planet, to: number) {
  if (s.pushes < 1) return false
  const way = aim(s, to)
  if (!way) return false
  const end = way[way.length - 1], fill = has(s, 'shove') ? [...new Set(way.slice(1).flatMap((i) => [i, ...ways(s)[i]]))].filter((i) => open(s, i) && s.cover[i] < 60) : way.slice(1)
  const wide = fill.length ? fill : [end], { got } = take(s, wide.length * 0.65, way[0], has(s, 'rafts') ? -1 : CONT[to], 45)
  s.pushes--
  // They fill the place they were sent to first, then the way back to the flock, then the sides. Nobody runs where there is no one left to stay.
  const order = [...way.slice(1).reverse(), ...wide.filter((i) => !way.includes(i)).sort((a, b) => apart(a, end) - apart(b, end))], load = Math.max(got, 65), filled: number[] = []
  for (let left = load, k = 0; k < order.length && left >= (k ? 33 : 1); k++) { filled.push(order[k]); left -= Math.max(0, 65 - s.cover[order[k]]) }
  s.moves.push({ way: [way[0], ...filled], load, left: MOVE_SECONDS })
  return true
}

/** The cells of each continent where sheep stand to be counted. */
const COUNTED = PLACES.map((_, c) => LAND.map((_, i) => i).filter((i) => CONT[i] === c && !CITIES.has(i)))
export function inside(s: Planet, c: number) {
  let sum = 0
  for (const i of COUNTED[c] ?? []) if (i !== s.base[c]) sum += s.cover[i]
  return sum / 100
}
/** The most a city may ask for, so that the grass of its own continent is always enough. */
const MOST = PLACES.map((_, c) => LAND.filter((l, i) => l === 'g' && CONT[i] === c).length * 0.6)
/** Sheep a city costs. Each continent that falls puts the others on their guard. */
export const price = (s: Planet, i: number) => Math.min(MOST[CONT[i]], WALLS[CITIES.get(i)!] * (1 + 0.4 * s.won.length)) * PER_CELL * (won(s, NORTH) ? 0.5 : 1) * (has(s, 'rams') ? 0.5 : 1)
/** Sheep on the continent of a city that could be sent into it. */
export const ready = (s: Planet, i: number) => inside(s, CONT[i]) * pile(s)
/** A city alone on its island is reached from the closest shore. */
const GATES = new Map([...CITIES.keys()].map((i) => [i, NEAR[i].length ? NEAR[i] : FORDS.get(i) ?? []]))
export const atGates = (s: Planet, i: number) => GATES.get(i)!.some((j) => s.cover[j] > 20)
export const canStorm = (s: Planet, i: number) => standing(s, i) && atGates(s, i) && ready(s, i) >= price(s, i)
export function storm(s: Planet, i: number) {
  if (!canStorm(s, i)) return false
  const { gone } = take(s, price(s, i) / pile(s), i, CONT[i])
  s.raids.push({ city: i, from: gone.filter((_, k) => k % Math.ceil(gone.length / 24) === 0), left: RAID_SECONDS })
  return true
}
function fall(s: Planet, city: number) {
  const c = CONT[city], before = pile(s)
  s.quiet.push(city)
  s.cover[city] = 60
  if (won(s, c) || !citiesOf(c).every((i) => s.quiet.includes(i))) return
  s.won.push(c)
  // More of them fit, so the same flock covers less of each place.
  if (pile(s) > before) s.cover = s.cover.map((n) => (n * before) / pile(s))
}

/** Sheep the next crossing costs. */
export const fare = (s: Planet) => (FARES[s.opened.length - 1] ?? 0) * PER_CELL * (won(s, OCEANIA) ? 0.5 : 1)
/** The next one can only be chosen once the last one is theirs. */
export const choosing = (s: Planet) => s.opened.length < 6 && s.opened.every((c) => won(s, c) || (has(s, 'tracks') && citiesOf(c).filter((i) => !s.quiet.includes(i)).length <= 1))
/** From the shore of theirs closest to a continent, to the grass there. */
function crossing(s: Planet, c: number): [number, number] {
  let best: [number, number] = [HOME, 0], near = Infinity
  const to = LAND.map((_, i) => i).filter((i) => CONT[i] === c && LAND[i] === 'g' && !CITIES.has(i) && NEAR[i].filter((j) => LAND[j] === 'g' && !CITIES.has(j)).length >= 5)
  s.cover.forEach((n, i) => { if (n >= 60 && CONT[i] >= 0) for (const j of to) { const d = apart(i, j); if (d < near) { near = d; best = [i, j] } } })
  return best
}
export function sail(s: Planet, c: number) {
  const [from, to] = crossing(s, c), long = 2.5 + apart(from, to) * 0.06
  s.opened.push(c)
  s.base[c] = to
  s.sails.push({ from, to, left: long, long })
}
const boats = (s: Planet): Offer<Planet>[] => (choosing(s) ? PLACES.map((name, c): Offer<Planet> => ({
  id: `cont${c}`, place: true, mark: 'boat', name, effect: fill('Once it is yours: {gift}', { gift: fill(GIFTS[c], {}) }), wool: 0, cheese: 0, sheep: fare(s),
  pay: (s) => { take(s, fare(s) / pile(s), crossing(s, c)[0]) }, buy: (s) => sail(s, c),
})).filter((_, c) => !s.opened.includes(c)) : [])

/** The standing city the flock is after: the cheapest on the continent it is on. */
export const target = (s: Planet) => [...CITIES.keys()].filter((i) => standing(s, i) && s.opened.includes(CONT[i])).sort((a, b) => WALLS[CITIES.get(a)!] - WALLS[CITIES.get(b)!])
/** Where the flock would push if nobody told it: towards a city it has not reached, or else wherever there is room. */
export function forward(s: Planet) {
  const edge = s.cover.map((_, i) => i).filter((i) => s.cover[i] < 20 && open(s, i) && ways(s)[i].some((j) => s.cover[j] >= 60))
  if (!edge.length) return -1
  const goal = target(s).find((i) => !atGates(s, i) && edge.some((j) => CONT[j] === CONT[i]))
  if (goal === undefined) return edge[Math.floor(Math.random() * edge.length)]
  return edge.filter((j) => CONT[j] === CONT[goal]).reduce((b, j) => (apart(j, goal) + Math.random() < apart(b, goal) ? j : b))
}

const LINES: Record<number, string> = { 1: '{city} has gone quiet.', 8: 'Nobody is picking up in {city}.', 13: '{city} left the lights on.', 20: '{city} waved.' }

// Where barking holds the flock back. Only changes when a city falls.
const held = new Uint8Array(CELLS)
let heldFor: unknown = null, heldAt = -1
function hold(s: Planet) {
  if (heldFor === s && heldAt === s.quiet.length) return
  heldFor = s; heldAt = s.quiet.length
  held.fill(0)
  for (const [c, cells] of HEARD) if (!s.quiet.includes(c)) for (const i of cells) held[i] = 1
}
function tick(s: Planet, dt: number) {
  s.time += dt
  const start = filled(s) * pile(s)
  s.wool += start * value(s) * dt
  s.pushes = Math.min(MAX_PUSHES, s.pushes + dt / PUSH_EVERY)
  const rate = spread(s) * dt, { cover } = s, seeds: number[] = [], slow = has(s, 'bells') ? 1 : 0.3, free = has(s, 'rafts'), ships = won(s, EUROPE), swim = won(s, OCEANIA) ? 5 : 3
  hold(s)
  for (let i = 0; i < CELLS; i++) {
    const c = cover[i]
    if (c >= 100) continue
    if (c > 0) { cover[i] = Math.min(100, c + rate * PACE[i] * (held[i] ? slow : 1) * (CONT[i] < 0 ? swim : 1)); continue }
    if (!open(s, i)) continue
    if ((free ? SIDES : NEAR)[i].some((j) => cover[j] >= 60) || (ships && FORDS.get(i)?.some((j) => cover[j] >= 100))) seeds.push(i)
  }
  for (const i of seeds) cover[i] = 0.5
  // Only the ones that were born. Being pushed, sent or lost is not growth.
  s.growth += ((filled(s) * pile(s) - start) / dt - s.growth) * Math.min(1, dt)
  for (const m of s.moves) if ((m.left -= dt) <= 0) {
    const to = m.way.slice(1)
    let { load } = m
    for (const most of [65, 100]) for (const i of to) { const n = Math.min(load, Math.max(0, most - cover[i])); cover[i] += n; load -= n }
  }
  s.moves = s.moves.filter((m) => m.left > 0)
  for (const r of s.raids) if ((r.left -= dt) <= 0) fall(s, r.city)
  s.raids = s.raids.filter((r) => r.left > 0)
  for (const v of s.sails) if ((v.left -= dt) <= 0) for (const i of [v.to, ...NEAR[v.to]]) if (LAND[i] === 'g' && !CITIES.has(i)) s.cover[i] = Math.max(s.cover[i], 70)
  s.sails = s.sails.filter((v) => v.left > 0)
  s.idle += dt
  if (s.idle > 1) {
    s.idle = 0
    if (has(s, 'lead') && s.pushes >= 1) push(s, forward(s))
    // The last city of a continent gives up once there is no way out of it.
    if (has(s, 'tracks')) for (const c of s.opened) {
      const left = citiesOf(c).filter((i) => standing(s, i))
      if (left.length === 1 && citiesOf(c).every((i) => i === left[0] || s.quiet.includes(i)) && GATES.get(left[0])!.every((j) => s.cover[j] >= 60 || CITIES.has(j) || !open(s, j)) && atGates(s, left[0])) s.raids.push({ city: left[0], from: [], left: RAID_SECONDS })
    }
    // Not down to the last sheep, or they would never get far.
    if (has(s, 'lead')) { const i = target(s).find((i) => canStorm(s, i)); if (i !== undefined && ready(s, i) > price(s, i) * 1.25) storm(s, i) }
  }
  const now = filled(s)
  s.peak = Math.max(s.peak, now)
}

/** What to say about the city that fell last, if anything. */
export function cityLine(s: Planet) {
  const last = s.quiet[s.quiet.length - 1], c = CONT[last]
  if (s.won[s.won.length - 1] === c && citiesOf(c).every((i) => s.quiet.includes(i))) return fill(c === EUROPE ? '{place} is yours. Now there are boats' : '{place} is yours. {gift}', { place: fill(PLACES[c], {}), gift: fill(GIFTS[c], {}) })
  const line = LINES[s.quiet.length]
  return line ? fill(line, { city: fill(CITIES.get(last)!, {}) }) : null
}

let counted = '', cells = 0
function roomy(s: Planet) {
  // Counting the whole map takes a while, and it only changes with these.
  const now = [s.opened, s.quiet, s.upgrades].join('|')
  if (now !== counted) { counted = now; cells = LAND.reduce((t, _, i) => t + (open(s, i) ? 1 : 0), 0) }
  return cells * pile(s)
}
const terrain: Record<string, string> = { axes: 'f', wells: 'd', coats: 'i', rafts: '.' }

export const planet: Act<Planet> = {
  tick,
  offers: (s): Offer<Planet>[] => [...boats(s), ...upgradeOffers(s, UPGRADES.filter((u) => s.won.length >= (u.after ?? 0)), s.peak)],
  spare: (s) => s.opened.reduce((t, c) => t + inside(s, c), 0) * pile(s),
  paySheep(s, n) {
    const some = s.cover.map((c, i) => i).filter((i) => s.cover[i] >= 60 && CONT[i] >= 0)
    take(s, n / pile(s), some[Math.floor(Math.random() * some.length)] ?? HOME)
  },
  sheep: (s) => filled(s) * pile(s),
  room: roomy, ...NO_CHEESE,
  lambs: (s) => s.growth, earns: woolRate,
  done: (s) => s.cover.every((c) => c >= 100),
  progress: (s) => (s.quiet.length / CITIES.size) * 0.8 + (filled(s) / CELLS) * 0.2,
  about(s, stat) {
    if (stat === 'wool') return ['Wool', ['The world brings in', per(woolRate(s))], ['Fallen cities', `${s.quiet.length}/${CITIES.size}`]]
    return ['Sheep', ['Spreading', per(s.growth)], ['Land and sea covered', `${Math.floor((filled(s) / CELLS) * 100)}%`]]
  },
  gauge(id) {
    if (id in terrain) return ['Room', (s) => roomy(s), fmt]
    if (id === 'loom') return ['Wool', (s) => woolRate(s), per]
    if (id === 'hooves') return ['Time to fill a patch', (s) => 100 / spread(s), secs]
    return null
  },
}
