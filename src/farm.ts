// The first act. No DOM in here, so the simulator plays the same game the browser does.
import { fmt, has, per, upgradeOffers, type Act, type Offer, type Upgrade, secs } from './act.ts'

export const FIRST_NIGHT = 1000 // sheep to count when the first day ends
/** How many fields there are to buy. The second day goes on past the village. */
const LAND = [11, 16, 11]
const fields = (s: Farm) => LAND[s.day - 1] ?? 11
export const goal = (s: Farm) => FIELDS[fields(s) - 1].cap
/** As many coats as are kept one by one. In a larger flock each of them, and each sheep on the screen, stands for several. */
export const HERD = 1000
export const RIPE_SECONDS = 120
export const RIPE_VALUE = 3
const WHEEL_SECONDS = 10

export interface Wheel { size: number; age: number }

export interface Farm {
  day: number
  time: number
  wool: number
  flock: number
  coats: number[] // one entry per sheep up to HERD, 0 shorn to 1 full, and up to 3 for merinos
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
  golden: number // the sheep with a golden fleece, or -1
  gild: number // seconds until the next one
  strike: number // seconds until the crew follows another cut
  led: number[] // sheep the crew has just cut because the player did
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
  { name: 'The football ground', cap: 1600, wool: 13500, cheese: 1700 },
  { name: 'The station', cap: 2500, wool: 22500, cheese: 2800 },
  { name: 'The hospital', cap: 4000, wool: 38000, cheese: 4600 },
  { name: 'The airfield', cap: 6300, wool: 63000, cheese: 7500 },
  { name: 'The next village', cap: 10000, wool: 105000, cheese: 12000 },
]

/** What there is to say about each place, on the first, second and third day. */
const LINES: Record<string, string[]> = {
  "Miller's farm": ['Miller waved from the road.', 'Miller did not wave.', 'Miller is out grazing.'],
  'The common': ['Someone took the benches in.', 'The benches are back. They face the sheep.', 'Nobody remembers any benches.'],
  'The churchyard': ['The sheep keep off one of the graves.', 'There is one more grave than yesterday.', 'The graves are numbered now.'],
  'The school': ['The bell still rings at three.', 'The bell rang once and stopped.', 'On the blackboard: 998, 999.'],
  'The village': ['They left the lights on.', 'There is a sheep at every window.', 'You used to live here.'],
  // Only the second day gets this far.
  'The football ground': ['', 'Eleven of them on each side.'],
  'The station': ['', 'They wait on the platform, all facing the same way.'],
  'The hospital': ['', 'Every bed is taken. Nobody is ill.'],
  'The airfield': ['', 'Nothing has landed for days.'],
  'The next village': ['', 'They had already heard about you.'],
}

export const UPGRADES: Upgrade[] = [
  { id: 'shears1', name: 'Sharp shears', effect: 'Now and then a sheep grows a golden fleece, worth ten. Cut it yourself, and every sheep around it is ready to shear', wool: 40, at: 2 },
  { id: 'clover1', name: 'Clover', effect: 'Flowers all over your land. Fleece grows faster and is worth 50% more', wool: 80, at: 3 },
  { id: 'milk', name: 'Milking stool', effect: 'Lambs come three times as fast', wool: 110, at: 3 },
  { id: 'cellar', name: 'Cellar', effect: 'Milk becomes cheese when the land is full', wool: 160, at: 4, needs: 'milk' },
  { id: 'dog', name: 'Sheepdog', effect: 'Goes off by itself every half minute and comes back with three wild sheep, or with their wool if the land is full', wool: 120, at: 5 },
  { id: 'crew1', name: 'Sharper blades', effect: 'Each shepherd shears two sheep at a time', wool: 150, at: 5 },
  { id: 'shears2', name: 'Two-handed shears', effect: 'One pass shears five sheep at once, even half-grown ones. What you cut yourself is worth triple', wool: 220, at: 6, needs: 'shears1' },
  { id: 'merino', name: 'Merino rams', effect: 'A full fleece keeps growing, up to three times the wool. New land costs no cheese', wool: 0, sheep: 15, at: 5, not: 'dairy' },
  { id: 'dairy', name: 'Dairy ewes', effect: 'Twice the lambs and cheese, and twice as many market days', wool: 0, sheep: 15, at: 5, not: 'merino' },
  { id: 'gold', name: 'Golden shears', effect: 'You lead the crew: when you cut, every shepherd cuts one too, for two and a half times the wool. Up to once a second', wool: 0, sheep: 50, at: 7, not: 'hut' },
  { id: 'hut', name: "Shepherds' hut", effect: 'Every shepherd gets an apprentice, who does half as much', wool: 0, sheep: 50, at: 7, not: 'gold' },
  { id: 'cellar2', name: 'Deeper cellar', effect: 'Room for twice the cheese. Each ripe one makes wool pay 2% more', wool: 400, at: 7, needs: 'cellar' },
  { id: 'crew2', name: 'Shearing shed', effect: 'Sheep queue at the door, and shepherds shear three times as many', wool: 650, at: 8, needs: 'crew1' },
]

/** Shepherds who are already there in the morning. They cost nothing, and do not make the next ones dearer. */
const gifts = (day: number) => (day > 2 ? 12 : day > 1 ? 2 : 0)

/** Day 2 pays triple. From day 3 the shepherds and their tools are still there. */
export function newFarm(day = 1): Farm {
  const flock = 3
  return {
    day, time: 0, wool: 0, flock, coats: Array(flock).fill(1), fields: 1, shepherds: gifts(day), bought: 0,
    upgrades: day > 2 ? UPGRADES.filter((u) => !u.not).map((u) => u.id) : [], wheels: [], curd: 0, curdTime: 0, crew: 0, next: 0, market: 0, hand: 1, golden: -1, gild: 0, strike: 0, led: [], stray: 70,
  }
}

export const capacity = (s: Farm) => FIELDS[s.fields - 1].cap
export const count = (s: Farm) => Math.floor(s.flock + 1e-9)
/** How many sheep each coat stands for. */
export const each = (s: Farm) => Math.max(1, count(s) / HERD)
/** Puts coats on the sheep that have none yet. */
const dress = (s: Farm, coat: number) => { while (s.coats.length < Math.min(HERD, count(s))) s.coats.push(coat) }
const ripe = (s: Farm) => s.wheels.reduce((n, w) => n + (w.age >= RIPE_SECONDS ? 1 : 0), 0)
export const fleeceValue = (s: Farm) => (s.day > 1 ? 3 : 1) * (has(s, 'cellar2') ? 1 + 0.02 * ripe(s) : 1) * (has(s, 'clover1') ? 1.5 : 1)
const longest = (s: Farm) => (has(s, 'merino') ? 3 : 1)
/** Cuts a second. Moving the shears faster does not help, so a finger and a mouse are worth the same. */
export const handRate = (s: Farm) => (has(s, 'shears2') ? 2 : 1)
const plain = (s: Farm) => 20 / (has(s, 'clover1') ? 1.25 : 1)
/** How many shepherds have nothing to cut. They comb the flock, and fleece grows faster for it. */
export const idle = (s: Farm) => (s.shepherds ? Math.max(0, s.shepherds * (1 - count(s) / plain(s) / crewRate(s))) : 0)
export const regrow = (s: Farm) => plain(s) / (1 + 0.25 * idle(s))
/** Coats the shepherds cut a second, and how many sheep that is. */
const cuts = (s: Farm) =>
  s.shepherds * 0.4 * (has(s, 'crew1') ? 2 : 1) * (has(s, 'crew2') ? 3 : 1) * (has(s, 'hut') ? 1.5 : 1)
export const crewRate = (s: Farm) => cuts(s) * each(s)
export const slots = (s: Farm) => (has(s, 'cellar2') ? 24 : 12)
export const milkRate = (s: Farm) => (has(s, 'milk') ? count(s) * 0.03 * (has(s, 'dairy') ? 2 : 1) : 0)
// Milk goes to the lambs while there is room for them, and to the cellar once the land is full.
export const makingCheese = (s: Farm) => has(s, 'cellar') && s.wheels.length < slots(s) && count(s) >= capacity(s)
export const wheelValue = (w: Wheel) => w.size * (1 + (RIPE_VALUE - 1) * Math.min(1, w.age / RIPE_SECONDS))
export const cheese = (s: Farm) => s.curd + s.wheels.reduce((t, w) => t + wheelValue(w), 0)
/** Fresh cheese, and what the older wheels gain by waiting. */
const cheeseGain = (s: Farm) => (makingCheese(s) ? milkRate(s) : 0) + s.wheels.reduce((t, w) => t + (w.age < RIPE_SECONDS ? (w.size * (RIPE_VALUE - 1)) / RIPE_SECONDS : 0), 0)

/** Lambs a second with land to spare. */
const births = (s: Farm) => 0.012 * (has(s, 'milk') ? 3 : 1) * (s.day > 2 ? 4 : 1) * (has(s, 'dairy') ? 2 : 1) * s.flock
export function lambRate(s: Farm) {
  if (s.flock < 2 || count(s) >= capacity(s)) return 0
  const room = 1 - s.flock / (capacity(s) * 1.15)
  return births(s) * Math.max(0, room)
}

export function tick(s: Farm, dt: number): number[] {
  s.time += dt
  s.market = Math.max(0, s.market - dt)
  const grow = dt / regrow(s), most = longest(s)
  s.hand = Math.min(has(s, 'shears2') ? SWATHE : 1.5, s.hand + handRate(s) * dt)
  s.strike = Math.max(0, s.strike - dt)
  if (has(s, 'shears1') && s.golden < 0 && (s.gild -= dt) < 0) { s.golden = Math.floor(Math.random() * s.coats.length); s.coats[s.golden] = Math.max(1, s.coats[s.golden]) }
  s.stray -= dt
  if (s.stray < 0 && has(s, 'dog') ? s.stray < -8 : s.stray < -STRAY_WAITS) has(s, 'dog') ? fetch(s) : (s.stray = nextStray())
  for (let i = 0; i < s.coats.length; i++) s.coats[i] = Math.min(most, s.coats[i] + grow)

  s.flock = Math.min(capacity(s), s.flock + lambRate(s) * dt)
  dress(s, 0)

  for (const w of s.wheels) w.age += dt
  if (makingCheese(s)) {
    s.curd += milkRate(s) * dt
    s.curdTime += dt
    if (s.curdTime >= WHEEL_SECONDS) {
      if (s.curd > 0) s.wheels.push({ size: s.curd, age: 0 })
      s.curd = s.curdTime = 0
    }
  }

  const shorn = s.led
  s.led = []
  const n = s.coats.length
  s.crew = Math.min(s.crew + cuts(s) * dt, Math.max(1, cuts(s) * dt))
  for (let looked = 0; s.crew >= 1 && looked < n; looked++) {
    s.next = (s.next + 1) % n
    if (s.next !== s.golden && shear(s, s.next)) { s.crew -= 1; shorn.push(s.next) }
  }
  return shorn
}

/** One more in the flock. A lamb already on its way never takes the last place. */
const join = (s: Farm) => { s.flock = Math.min(capacity(s), s.flock + 1) }

const STRAY_WAITS = 25
export const LUCKY = 10
/** How many the two-handed shears take in one pass. */
export const SWATHE = 5
const GILD_EVERY = 12
const nextStray = (s?: Farm) => (60 + Math.random() * 50) / (s && has(s, 'dog') ? 2.5 : 1)
/** The wool on a lost sheep: it has not been shorn for a long time. */
export const strayWool = (s: Farm) => Math.max(16, (count(s) / regrow(s)) * 40) * fleeceValue(s)
/** Brings the lost sheep in. It joins the flock if there is room, and it has not been shorn for a long time. */
export function fetch(s: Farm): number {
  if (s.stray >= 0) return 0
  s.stray = nextStray(s)
  const got = strayWool(s)
  s.wool += got
  for (let k = has(s, 'dog') ? 3 : 1; k > 0 && count(s) < capacity(s); k--) { join(s); dress(s, 0) }
  return got
}

/** Shears one sheep. Returns the wool gained, or 0 if its fleece has not finished growing. */
export function shear(s: Farm, i: number, byHand = false, led = false): number {
  if (!(s.coats[i] >= ((byHand || led) && has(s, 'shears2') ? 0.5 : 1))) return 0
  if (byHand) { if (s.hand < 1) return 0; s.hand-- }
  const got = s.coats[i] * each(s) * fleeceValue(s) * (i === s.golden ? LUCKY : 1) * (byHand && has(s, 'shears2') ? 3 : 1) * (led ? 2.5 : 1)
  s.coats[i] = 0
  if (i === s.golden) { s.golden = -1; s.gild = GILD_EVERY }
  s.wool += got
  if (byHand && has(s, 'gold') && !s.strike) {
    s.strike = 1
    for (let k = 0, left = s.shepherds; left > 0 && k < s.coats.length; k++) { s.next = (s.next + 1) % s.coats.length; if (s.next !== s.golden && shear(s, s.next, false, true)) { left--; s.led.push(s.next) } }
  }
  return got
}
/** The golden fleece wakes up the ones around it. */
export const ripen = (s: Farm, list: number[]) => { for (const i of list) if (i < s.coats.length) s.coats[i] = Math.max(1, s.coats[i]) }
/** What a purchase gives on the spot, so that it is felt at once. */
function gift(s: Farm, id: string) {
  if (id === 'clover1') ripen(s, s.coats.map((_, i) => i))
  if (id === 'milk') for (let k = 0; k < 3 && count(s) < capacity(s); k++) { join(s); dress(s, 0) }
  if (id === 'cellar') s.wheels.push({ size: 4, age: RIPE_SECONDS })
  if (id === 'dog') s.stray = -5
  if (id === 'shears1') s.gild = 0
}

export const marketEvery = (s: Farm) => (has(s, 'dairy') ? 30 : 60)
export const marketPrice = (s: Farm) => 12 * fleeceValue(s)
const sheepPrice = (s: Farm) => Math.ceil(2 * 1.32 ** s.bought)
const shepherdPrice = (s: Farm) => Math.ceil(25 * 1.3 ** Math.max(0, s.shepherds - gifts(s.day)))

/** Everything on sale right now, in the order the panel lists it. */
export function offers(s: Farm): Offer<Farm>[] {
  const list: Offer<Farm>[] = []
  const field = FIELDS[s.fields]
  if (field && s.fields < fields(s) && (s.fields > 1 || s.bought >= 2 || count(s) >= 4)) list.push({
    id: 'field', place: true, line: LINES[field.name]?.[s.day - 1], name: field.name, effect: '',
    wool: Math.round((field.wool * (field.cheese ? 2 : 1) * (s.fields > 3 ? 1.35 : 1)) / (s.day > 2 ? 2 : 1)), cheese: has(s, 'merino') ? 0 : field.cheese / (s.day > 2 ? 2 : 1), buy: (s) => { s.fields++ },
  })
  if (s.fields < 4) list.push({
    id: 'sheep', name: 'Sheep', effect: 'Comes with a full fleece', wool: sheepPrice(s), cheese: 0, full: count(s) >= capacity(s),
    buy: (s) => { s.bought++; join(s); dress(s, 1) },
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
  list.push(...upgradeOffers(s, UPGRADES, s.fields, gift))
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
    s.golden = -1
    s.flock = Math.max(2, s.flock - n)
    s.coats.sort((a, b) => a - b).splice(0, s.coats.length - Math.min(HERD, count(s)))
  },
  cheeseRate: (s) => (has(s, 'cellar') ? cheeseGain(s) : null),
  sheep: count, room: capacity, lambs: lambRate,
  done: (s) => count(s) >= goal(s),
  // Evened out, since a flock grows faster the larger it is.
  progress: (s) => Math.min(1, (count(s) / goal(s)) ** 0.4),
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
    if (id === 'merino') return ['A fleece is worth up to', (s) => fleeceValue(s) * longest(s), fmt]
    if (id === 'dairy') return ['Lambs, while there is room', births, per]
    if (id === 'shepherd' || id === 'hut' || id.startsWith('crew')) return ['Shepherds shear', (s) => crewRate(s), per]
    if (id === 'clover1') return ['Time to regrow', (s) => regrow(s), secs]
    if (id === 'milk') return ['Lambs, while there is room', births, per]
    if (id === 'cellar2') return ['Room in the cellar', (s) => slots(s), fmt]
    if (id === 'field') return ['Room', (s) => capacity(s), fmt]
    return null
  },
}
