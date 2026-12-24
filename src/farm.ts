// The first act. No DOM in here, so the simulator plays the same game the browser does.
import { fmt, has, per, upgradeOffers, type Act, type Offer, type Upgrade, secs } from './act.ts'

export const GOAL = 1000
export const RIPE_SECONDS = 120
export const RIPE_VALUE = 3
const WHEEL_SECONDS = 10

export interface Wheel { size: number; age: number }

export interface Farm {
  day: number
  time: number
  wool: number
  flock: number
  coats: number[] // one entry per sheep, 0 shorn to 1 full, and up to 3 for merinos
  fields: number
  shepherds: number
  bought: number
  upgrades: string[]
  wheels: Wheel[]
  curd: number
  curdTime: number
  crew: number // fractional shears the shepherds have banked
  next: number // sheep the shepherds look at next
  market: number // seconds until the next market day
  hand: number // cuts the player has ready
  stray: number // seconds until a lost sheep turns up, or below 0 while one is waiting
}

export interface Field { name: string; cap: number; wool: number; cheese: number }

export const FIELDS: Field[] = [
  { name: 'Home field', cap: 6, wool: 0, cheese: 0 },
  { name: 'Back field', cap: 12, wool: 25, cheese: 0 },
  { name: 'Creekside', cap: 22, wool: 70, cheese: 0 },
  { name: 'Long field', cap: 36, wool: 180, cheese: 0 },
  { name: 'Old orchard', cap: 58, wool: 280, cheese: 25 },
  { name: 'North slope', cap: 95, wool: 550, cheese: 60 },
  { name: "Miller's farm", cap: 155, wool: 1000, cheese: 110 },
  { name: 'The common', cap: 250, wool: 1700, cheese: 200 },
  { name: 'The churchyard', cap: 400, wool: 2900, cheese: 350 },
  { name: 'The school', cap: 640, wool: 4800, cheese: 600 },
  { name: 'The village', cap: 1000, wool: 8000, cheese: 1000 },
]

/** What there is to say about each place, on the first, second and third day. */
const LINES: Record<string, string[]> = {
  "Miller's farm": ['Miller waved from the road.', 'Miller did not wave.', 'Miller is out grazing.'],
  'The common': ['Someone took the benches in.', 'The benches are back. They face the sheep.', 'Nobody remembers any benches.'],
  'The churchyard': ['The sheep keep off one of the graves.', 'There is one more grave than yesterday.', 'The graves are numbered now.'],
  'The school': ['The bell still rings at three.', 'The bell rang once and stopped.', 'On the blackboard: 998, 999.'],
  'The village': ['They left the lights on.', 'There is a sheep at every window.', 'You used to live here.'],
}

export const UPGRADES: Upgrade[] = [
  { id: 'shears1', name: 'Sharp shears', effect: 'One fleece in six that you cut is a golden one, worth four', wool: 40, at: 2 },
  { id: 'clover1', name: 'Clover', effect: 'Fleece grows 50% faster', wool: 80, at: 3 },
  { id: 'milk', name: 'Milking stool', effect: 'Lambs come three times as fast', wool: 110, at: 3 },
  { id: 'cellar', name: 'Cellar', effect: 'Milk becomes cheese when the land is full', wool: 160, at: 4, needs: 'milk' },
  { id: 'dog', name: 'Sheepdog', effect: 'Brings in the lost sheep you do not fetch yourself', wool: 120, at: 5 },
  { id: 'crew1', name: 'Sharper blades', effect: 'Shepherds work twice as fast', wool: 150, at: 5 },
  { id: 'ram', name: 'Prize ram', effect: 'Twice as many lambs', wool: 420, at: 6 },
  { id: 'shears2', name: 'Two-handed shears', effect: 'You shear twice as fast, and what you cut is half grown again', wool: 300, at: 6, needs: 'shears1' },
  { id: 'merino', name: 'Merino rams', effect: 'A full fleece keeps growing, up to three times the wool. New land costs no cheese', wool: 0, sheep: 15, at: 5, not: 'dairy' },
  { id: 'dairy', name: 'Dairy ewes', effect: 'Twice the lambs and cheese, and twice as many market days', wool: 0, sheep: 15, at: 5, not: 'merino' },
  { id: 'gold', name: 'Golden shears', effect: 'What you shear yourself pays triple', wool: 0, sheep: 50, at: 7, not: 'hut' },
  { id: 'hut', name: "Shepherds' hut", effect: 'Shepherds work 50% faster', wool: 0, sheep: 50, at: 7, not: 'gold' },
  { id: 'cellar2', name: 'Deeper cellar', effect: 'Room for twice the cheese. Each ripe one makes wool pay 2% more', wool: 900, at: 7, needs: 'cellar' },
  { id: 'clover2', name: 'Richer soil', effect: 'A quarter more sheep fit on your land', wool: 450, at: 6, needs: 'clover1' },
  { id: 'crew2', name: 'Shearing shed', effect: 'Shepherds work twice as fast', wool: 500, at: 8, needs: 'crew1' },
  { id: 'crew3', name: 'Night shift', effect: 'Shepherds work twice as fast', wool: 1100, at: 9, needs: 'crew2' },
]

/** Shepherds who are already there in the morning. They cost nothing, and do not make the next ones dearer. */
const gifts = (day: number) => (day > 2 ? 12 : day > 1 ? 2 : 0)

/** Day 2 pays triple. From day 3 the shepherds and their tools are still there. */
export function newFarm(day = 1): Farm {
  const flock = 3
  return {
    day, time: 0, wool: 0, flock, coats: Array(flock).fill(1), fields: 1, shepherds: gifts(day), bought: 0,
    upgrades: day > 2 ? UPGRADES.filter((u) => !u.not).map((u) => u.id) : [], wheels: [], curd: 0, curdTime: 0, crew: 0, next: 0, market: 0, hand: 1, stray: 70,
  }
}

export const capacity = (s: Farm) => Math.round(FIELDS[s.fields - 1].cap * (has(s, 'clover2') ? 1.25 : 1))
export const count = (s: Farm) => s.coats.length
const ripe = (s: Farm) => s.wheels.reduce((n, w) => n + (w.age >= RIPE_SECONDS ? 1 : 0), 0)
export const fleeceValue = (s: Farm) => (s.day > 1 ? 3 : 1) * (has(s, 'cellar2') ? 1 + 0.02 * ripe(s) : 1)
const longest = (s: Farm) => (has(s, 'merino') ? 3 : 1)
/** Cuts a second. Moving the shears faster does not help, so a finger and a mouse are worth the same. */
export const handRate = (s: Farm) => (has(s, 'shears2') ? 2 : 1)
const plain = (s: Farm) => 20 / (has(s, 'clover1') ? 1.5 : 1)
/** How many shepherds have nothing to cut. They comb the flock, and fleece grows faster for it. */
export const idle = (s: Farm) => (s.shepherds ? Math.max(0, s.shepherds * (1 - count(s) / plain(s) / crewRate(s))) : 0)
export const regrow = (s: Farm) => plain(s) / (1 + 0.25 * idle(s))
export const crewRate = (s: Farm) =>
  s.shepherds * 0.4 * (has(s, 'crew1') ? 2 : 1) * (has(s, 'crew2') ? 2 : 1) * (has(s, 'crew3') ? 2 : 1) * (has(s, 'hut') ? 1.5 : 1)
export const slots = (s: Farm) => (has(s, 'cellar2') ? 24 : 12)
export const milkRate = (s: Farm) => (has(s, 'milk') ? count(s) * 0.03 * (has(s, 'dairy') ? 2 : 1) : 0)
// Milk goes to the lambs while there is room for them, and to the cellar once the land is full.
export const makingCheese = (s: Farm) => has(s, 'cellar') && s.wheels.length < slots(s) && count(s) >= capacity(s)
export const wheelValue = (w: Wheel) => w.size * (1 + (RIPE_VALUE - 1) * Math.min(1, w.age / RIPE_SECONDS))
export const cheese = (s: Farm) => s.curd + s.wheels.reduce((t, w) => t + wheelValue(w), 0)
/** Fresh cheese, and what the older wheels gain by waiting. */
const cheeseGain = (s: Farm) => (makingCheese(s) ? milkRate(s) : 0) + s.wheels.reduce((t, w) => t + (w.age < RIPE_SECONDS ? (w.size * (RIPE_VALUE - 1)) / RIPE_SECONDS : 0), 0)

export function lambRate(s: Farm) {
  if (s.flock < 2 || count(s) >= capacity(s)) return 0
  const milk = has(s, 'milk') ? 3 : 1
  const room = 1 - s.flock / (capacity(s) * 1.15)
  return 0.012 * milk * (has(s, 'ram') ? 2 : 1) * (s.day > 2 ? 2 : 1) * (has(s, 'dairy') ? 2 : 1) * s.flock * Math.max(0, room)
}

export function tick(s: Farm, dt: number): number[] {
  s.time += dt
  s.market = Math.max(0, s.market - dt)
  const grow = dt / regrow(s), most = longest(s)
  s.hand = Math.min(1.5, s.hand + handRate(s) * dt)
  s.stray -= dt
  if (s.stray < 0 && has(s, 'dog') ? s.stray < -24 : s.stray < -STRAY_WAITS) has(s, 'dog') ? fetch(s) : (s.stray = nextStray())
  for (let i = 0; i < s.coats.length; i++) s.coats[i] = Math.min(most, s.coats[i] + grow)

  s.flock = Math.min(capacity(s), s.flock + lambRate(s) * dt)
  while (s.coats.length < Math.floor(s.flock + 1e-9)) s.coats.push(0)

  for (const w of s.wheels) w.age += dt
  if (makingCheese(s)) {
    s.curd += milkRate(s) * dt
    s.curdTime += dt
    if (s.curdTime >= WHEEL_SECONDS) {
      if (s.curd > 0) s.wheels.push({ size: s.curd, age: 0 })
      s.curd = s.curdTime = 0
    }
  }

  const shorn: number[] = []
  const n = s.coats.length
  s.crew = Math.min(s.crew + crewRate(s) * dt, Math.max(1, crewRate(s) * dt))
  for (let looked = 0; s.crew >= 1 && looked < n; looked++) {
    s.next = (s.next + 1) % n
    if (shear(s, s.next)) { s.crew -= 1; shorn.push(s.next) }
  }
  return shorn
}

/** One more in the flock. A lamb already on its way never takes the last place. */
const join = (s: Farm) => { s.flock = Math.min(capacity(s), s.flock + 1) }

const STRAY_WAITS = 25
const nextStray = () => 60 + Math.random() * 50
/** The wool on a lost sheep: it has not been shorn for a long time. */
export const strayWool = (s: Farm) => Math.max(16, (count(s) / regrow(s)) * 40) * fleeceValue(s)
/** Brings the lost sheep in. It joins the flock if there is room, and it has not been shorn for a long time. */
export function fetch(s: Farm): number {
  if (s.stray >= 0) return 0
  s.stray = nextStray()
  const got = strayWool(s)
  s.wool += got
  if (count(s) < capacity(s)) { join(s); s.coats.push(0) }
  return got
}

export const LUCKY = 4
/** Shears one sheep. Returns the wool gained, or 0 if its fleece has not finished growing. */
export function shear(s: Farm, i: number, byHand = false): number {
  if (!(s.coats[i] >= 1)) return 0
  if (byHand) { if (s.hand < 1) return 0; s.hand-- }
  const got = s.coats[i] * fleeceValue(s) * (byHand && has(s, 'gold') ? 3 : 1) * (byHand && has(s, 'shears1') && Math.random() < 1 / 6 ? LUCKY : 1)
  s.coats[i] = byHand && has(s, 'shears2') ? 0.5 : 0
  s.wool += got
  return got
}

export const marketEvery = (s: Farm) => (has(s, 'dairy') ? 30 : 60)
export const marketPrice = (s: Farm) => 12 * fleeceValue(s)
const sheepPrice = (s: Farm) => Math.ceil(2 * 1.32 ** s.bought)
const shepherdPrice = (s: Farm) => Math.ceil(25 * 1.3 ** Math.max(0, s.shepherds - gifts(s.day)))

/** Everything on sale right now, in the order the panel lists it. */
export function offers(s: Farm): Offer<Farm>[] {
  const list: Offer<Farm>[] = []
  const field = FIELDS[s.fields]
  if (field && (s.fields > 1 || s.bought >= 2 || count(s) >= 4)) list.push({
    id: 'field', place: true, line: LINES[field.name]?.[s.day - 1], name: field.name, effect: '',
    wool: Math.round((field.wool * (field.cheese ? 2 : 1)) / (s.day > 2 ? 2 : 1)), cheese: has(s, 'merino') ? 0 : field.cheese / (s.day > 2 ? 2 : 1), buy: (s) => { s.fields++ },
  })
  if (s.fields < 4) list.push({
    id: 'sheep', name: 'Sheep', effect: 'Comes with a full fleece', wool: sheepPrice(s), cheese: 0, full: count(s) >= capacity(s),
    buy: (s) => { s.bought++; join(s); s.coats.push(1) },
  })
  if (s.fields >= 2) list.push({
    id: 'shepherd', name: 'Shepherd', effect: 'Shears the sheep for you. With none to shear, combs them so the fleece grows faster', wool: shepherdPrice(s), cheese: 0, have: s.shepherds,
    buy: (s) => { s.shepherds++ },
  })
  if (s.fields >= 4) {
    const n = Math.ceil(count(s) / 5)
    list.push({
      id: 'market', name: 'Market day', effect: 'Sells a fifth of the flock', wool: 0, cheese: 0, sheep: n, wait: s.market,
      buy: (s) => { s.wool += n * marketPrice(s); s.market = marketEvery(s) },
    })
  }
  list.push(...upgradeOffers(s, UPGRADES, s.fields))
  return list
}

function payCheese(s: Farm, owed: number) {
  // Ripest wheels go first. They have nothing left to gain by waiting.
  for (const w of [...s.wheels].sort((a, b) => b.age - a.age)) {
    if (owed <= 0) break
    const value = wheelValue(w), take = Math.min(value, owed)
    w.size *= 1 - take / value
    owed -= take
  }
  s.curd = Math.max(0, s.curd - owed)
  s.wheels = s.wheels.filter((w) => w.size > 1e-6)
}

export const farm: Act<Farm> = {
  tick, offers, cheese, payCheese,
  spare: (s) => count(s) - 2,
  paySheep(s, n) {
    // The shorn ones go first.
    s.coats.sort((a, b) => a - b).splice(0, n)
    s.flock = Math.max(2, s.flock - n)
  },
  cheeseRate: (s) => (has(s, 'cellar') ? cheeseGain(s) : null),
  sheep: count, room: capacity, lambs: lambRate,
  done: (s) => count(s) >= GOAL,
  // Evened out, since a flock grows faster the larger it is.
  progress: (s) => Math.min(1, (count(s) / GOAL) ** 0.4),
  about(s, stat, income) {
    if (stat === 'wool') return ['Wool', ['Flock grows', per((count(s) / regrow(s)) * fleeceValue(s))], ['Shepherds bring in', per(income.crew)], ['You bring in', per(income.hand)], 'Only a full fleece can be cut.']
    if (stat === 'sheep') return ['Sheep', ['Lambs', per(lambRate(s))], ...(count(s) >= capacity(s) ? ['No room. Lambs need more land.'] : s.flock < 2 ? ['Lambs take two sheep.'] : [])]
    const fresh = makingCheese(s) ? milkRate(s) : 0
    return ['Cheese', 'It buys new land.', ["From the sheep's milk", per(fresh)], ['Ageing in the cellar', per(cheeseGain(s) - fresh)], ['Cheeses in the cellar', `${s.wheels.length}/${slots(s)}`],
      s.wheels.length >= slots(s) ? 'The cellar is full. Spend some to make more.' : count(s) < capacity(s) ? 'The milk is going to the lambs. Cheese starts once the land is full.' : 'A cheese is worth three times as much after two minutes.']
  },
  also: (id) => (id === 'shepherd' || id === 'hut' || id.startsWith('crew') ? ['Flock grows', (s) => (count(s) / regrow(s)) * fleeceValue(s), per] : null),
  gauge(id) {
    if (id === 'market') return ['Wool', (s) => s.wool, fmt]
    if (id === 'shears1') return null
    if (id === 'shears2') return ['You shear', (s) => handRate(s), per]
    if (id === 'merino') return ['A fleece is worth up to', (s) => fleeceValue(s) * longest(s), fmt]
    if (id === 'dairy') return ['Lambs', (s) => lambRate(s), per]
    if (id === 'shepherd' || id === 'hut' || id.startsWith('crew')) return ['Shepherds shear', (s) => crewRate(s), per]
    if (id === 'clover2') return ['Room', (s) => capacity(s), fmt]
    if (id === 'clover1') return ['Time to regrow', (s) => regrow(s), secs]
    if (id === 'milk' || id === 'ram') return ['Lambs', (s) => lambRate(s), per]
    if (id === 'cellar2') return ['Room in the cellar', (s) => slots(s), fmt]
    if (id === 'field') return ['Room', (s) => capacity(s), fmt]
    return null
  },
}
