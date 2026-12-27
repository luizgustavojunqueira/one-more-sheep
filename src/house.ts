// The first act on the way down. Sheep the size of ants on a kitchen floor: the player draws the trails, they walk them and carry
// crumbs home. There is no more land to buy. When the hole is full, every sheep is cut into two smaller ones. No DOM.
import { dec, fmt, halving, has, level, NO_CHEESE, per, share, upgradeOffers, type Act, type Base, type Offer, type Upgrade } from './act.ts'

/** The floor is 1 wide and TALL high, with the hole in the wall at the top. */
export const TALL = 1.15, HOME = { x: 0.5, y: 0.04 }, LAST = 5
export interface Point { x: number; y: number }
export interface Crumb extends Point { id: number; left: number; full: number; big: boolean }
export interface Trail { id: number; way: Point[]; long: number; crumb: number; worn: number }
export interface Walker { trail: number; at: number; back: boolean; load: number }
export interface House extends Base {
  sheep: number; halves: number; legs: number; bags: number; extra: number
  trails: Trail[]; crumbs: Crumb[]; walkers: Walker[]; ids: number
  due: number // seconds until the next crumb
  send: number // and until the next one sets out
  foot: number // and until somebody comes in
  step: (Point & { left: number }) | null
}
/** Things on the floor nobody walks through. */
export const THINGS = [{ x: 0.24, y: 0.42, r: 0.1 }, { x: 0.74, y: 0.36, r: 0.085 }, { x: 0.52, y: 0.72, r: 0.12 }]
/** Where they lie on the last night. */
export const BEDS: [number, number][] = []
for (let y = 0.16; y < TALL - 0.03; y += 0.125) for (let x = 0.09; x < 0.95; x += 0.137) if (THINGS.every((o) => Math.hypot(o.x - x, o.y - y) > o.r + 0.035)) BEDS.push([x, y])
/** How long the foot stays, and how many fit on one trail. Each walker stands for many once there are more. */
export const STEP = 3.2, CROWD = 18
const EVERY = 0.3 // seconds between two setting out on the same trail

export const room = (s: Pick<House, 'halves'>) => 30 * 4 ** s.halves
/** What fits at the smallest size. */
export const TOTAL = room({ halves: LAST })
export const most = (s: House) => 2 + s.extra
const speed = (s: House) => 0.11 * 1.25 ** s.legs * 0.93 ** s.halves
export const load = (s: House) => 1.5 ** s.bags * Math.max(1, s.sheep / 45)
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const blocked = (p: Point) => THINGS.some((o) => far(o, p) < o.r + 0.012)

function drop(s: House) {
  const near = has(s, 'sweep'), large = has(s, 'haul') ? 0.5 : 0.22
  for (let k = 0; k < 40; k++) {
    // Now and then a large one, always far from home.
    const big = Math.random() < large, p = { x: 0.07 + Math.random() * 0.86, y: big ? 0.8 + Math.random() * 0.28 : 0.2 + Math.random() * (near ? 0.45 : 0.88) }
    if (THINGS.some((o) => far(o, p) < o.r + 0.06) || s.crumbs.some((c) => far(c, p) < 0.13)) continue
    const full = 70 * 3.3 ** s.halves * (big ? 5 : 0.7 + Math.random() * 0.8)
    s.crumbs.push({ ...p, id: s.ids++, left: full, full, big })
    return
  }
}
export function newHouse(day: number): House {
  const s: House = { day, time: 0, wool: 0, upgrades: [], sheep: 6, halves: 0, legs: 0, bags: 0, extra: 0, trails: [], crumbs: [], walkers: [], ids: 1, due: 0, send: 0, foot: 55, step: null }
  for (let i = 0; i < 5; i++) drop(s)
  return s
}

const length = (way: Point[]) => way.reduce((t, p, i) => (i ? t + far(p, way[i - 1]) : 0), 0)
const clear = (way: Point[]) => way.every((p, i) => !i || Array.from({ length: 21 }, (_, k) => k / 20).every((k) => !blocked({ x: way[i - 1].x + (p.x - way[i - 1].x) * k, y: way[i - 1].y + (p.y - way[i - 1].y) * k })))
/** Lays a trail along the points drawn, if it goes from home to a crumb without crossing anything. The oldest one goes when there are too many. */
export function lay(s: House, way: Point[]): 'ok' | 'home' | 'crumb' | 'blocked' {
  if (way.length < 2 || far(way[0], HOME) > 0.12) return 'home'
  const end = way[way.length - 1], crumb = s.crumbs.filter((c) => far(c, end) < 0.09).sort((a, b) => far(a, end) - far(b, end))[0]
  if (!crumb) return 'crumb'
  const full = [HOME, ...way.slice(1, -1), { x: crumb.x, y: crumb.y }]
  if (!clear(full)) return 'blocked'
  s.trails = s.trails.filter((t) => t.crumb !== crumb.id)
  while (s.trails.length >= most(s)) s.trails.shift()
  s.trails.push({ id: s.ids++, way: full, long: length(full), crumb: crumb.id, worn: 0 })
  return 'ok'
}
export function along(t: Trail, at: number): Point {
  let left = at * t.long
  for (let i = 1; i < t.way.length; i++) {
    const a = t.way[i - 1], b = t.way[i], d = far(a, b)
    if (left <= d || i === t.way.length - 1) { const k = d ? Math.min(1, left / d) : 0; return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k } }
    left -= d
  }
  return t.way[0]
}
/** A way round the furniture: straight, or by one point beside whatever is in between. */
export function route(c: Point): Point[] | null {
  if (clear([HOME, c])) return [HOME, c]
  let best: Point[] | null = null
  for (const o of THINGS) for (let a = 0; a < 6.28; a += 0.4) {
    const m = { x: o.x + Math.cos(a) * (o.r + 0.05), y: o.y + Math.sin(a) * (o.r + 0.05) }, w = [HOME, m, c]
    if (m.x > 0.02 && m.x < 0.98 && clear(w) && (!best || length(w) < length(best))) best = w
  }
  return best
}
/** Opens a trail to the closest crumb without one. */
export function scout(s: House) {
  if (s.trails.length >= most(s)) return false
  const free = s.crumbs.filter((c) => !s.trails.some((t) => t.crumb === c.id)).sort((a, b) => far(a, HOME) - far(b, HOME))
  for (const c of free) { const w = route(c); if (w) return lay(s, w) === 'ok' }
  return false
}

const pull = (s: House, big: boolean) => load(s) * (big && has(s, 'haul') ? 3 : 1)
/** Crumbs a second along the trails that are open. */
export function earns(s: House) {
  if (!s.trails.length) return 0
  const each = Math.min(CROWD, s.sheep / s.trails.length)
  return s.trails.reduce((n, t) => n + Math.min((each * speed(s) * (1 + t.worn * 0.6)) / (2 * t.long), 1 / EVERY) * pull(s, !!s.crumbs.find((c) => c.id === t.crumb)?.big), 0)
}
/** Lambs from each crumb brought home. */
const fed = (s: House) => 0.036 * (has(s, 'sweep') ? 1.7 : 1)

function tick(s: House, dt: number) {
  s.time += dt
  if ((s.due -= dt) < 0 && s.crumbs.length < (has(s, 'sweep') ? 9 : 7)) { s.due = has(s, 'sweep') ? 3.5 : 7; drop(s) }
  // Everybody free leaves by the trails in turn.
  s.send = Math.max(-1, s.send - dt)
  for (; s.trails.length && s.send < 0; s.send += EVERY) for (const t of s.trails) if (s.walkers.length < Math.floor(s.sheep) && s.walkers.filter((w) => w.trail === t.id).length < CROWD) s.walkers.push({ trail: t.id, at: 0, back: false, load: 0 })
  const pace = speed(s), trails = new Map(s.trails.map((t) => [t.id, t])), crumbs = new Map(s.crumbs.map((c) => [c.id, c]))
  for (const w of s.walkers) {
    const t = trails.get(w.trail)
    if (!t) { w.at = -1; continue }
    // A trail gets faster the more it is walked.
    w.at += ((w.back ? -1 : 1) * pace * (1 + t.worn * 0.6) * dt) / t.long
    if (w.at >= 1) { const c = crumbs.get(t.crumb); w.at = 1; w.back = true; if (c) { w.load = Math.min(c.left, pull(s, c.big)); c.left -= w.load } }
    else if (w.at <= 0 && w.back) {
      w.at = -1; t.worn = Math.min(1, t.worn + 0.02)
      if (w.load) { s.wool += w.load; s.sheep = Math.min(room(s), s.sheep + w.load * fed(s)) }
    }
  }
  s.walkers = s.walkers.filter((w) => w.at >= 0)
  s.crumbs = s.crumbs.filter((c) => c.left > 1e-6)
  // A trail to nothing lasts until the last one on it is home.
  s.trails = s.trails.filter((t) => s.crumbs.some((c) => c.id === t.crumb) || s.walkers.some((w) => w.trail === t.id && w.load))
  if (has(s, 'scouts')) scout(s)
  // Somebody comes in for a glass of water. No sheep is hurt, but the trail under the foot is gone.
  if (s.step) { if ((s.step.left -= dt) < 0) s.step = null } else if ((s.foot -= dt) < 0 && s.trails.length) {
    s.foot = 40 + Math.random() * 25
    const t = s.trails[Math.floor(Math.random() * s.trails.length)]
    s.step = { ...along(t, 0.35 + Math.random() * 0.4), left: STEP }
    s.trails = s.trails.filter((o) => o !== t); s.walkers = s.walkers.filter((w) => w.trail !== t.id)
  }
}

export const UPGRADES: Upgrade[] = [
  { id: 'scouts', name: 'Scouts', effect: 'They open trails by themselves, to the closest crumb', wool: 350, at: 1 },
  { id: 'haul', name: 'Many hands', effect: 'Twice as many large crumbs fall, and they are carried together: each trip there brings three times as much', wool: 0, sheep: 25, at: 1, not: 'sweep' },
  { id: 'sweep', name: 'Messy eater', effect: 'Twice as many crumbs fall, closer to the hole, and each feeds 70% more lambs', wool: 0, sheep: 25, at: 1, not: 'haul' },
]
function halve(s: House) {
  s.sheep *= 2; s.halves++
  s.crumbs = []; s.trails = []; s.walkers = []; s.step = null; s.foot = Math.max(s.foot, 20)
  for (let i = 0; i < 5; i++) drop(s)
}
function offers(s: House): Offer<House>[] {
  const list: Offer<House>[] = [], left = room(s) - s.sheep
  if (s.halves < LAST) list.push(halving('Cut in half', 'Each sheep becomes two smaller ones, and four times as many fit', left > 1e-6 ? s.sheep / room(s) : null, 'The hole has to be full first', halve))
  list.push(...level(s, 'legs', 6, { name: 'Trot', effect: 'They walk faster', wool: Math.round(40 * 3.4 ** s.legs) }))
  if (s.extra < 3) list.push({ id: 'extra', name: 'One more trail', effect: 'Keep another trail open at the same time', wool: [60, 900, 9000][s.extra], cheese: 0, buy: (s) => { s.extra++ } })
  list.push(...level(s, 'bags', 6, { name: 'Wool pocket', effect: 'Each one carries more', wool: Math.round(70 * 3.6 ** s.bags) }))
  list.push(...upgradeOffers(s, UPGRADES, s.halves))
  return list
}
const sheep = (s: House) => Math.floor(s.sheep + 1e-6)
export const house: Act<House> = {
  tick, offers, sheep, earns,
  coin: { icon: 'crumb', more: '{n} more crumbs needed', away: '{n} crumbs while you were away' },
  room, ...NO_CHEESE,
  spare: (s) => sheep(s) - 6, paySheep(s, n) { s.sheep = Math.max(6, s.sheep - n) },
  lambs: (s) => (s.sheep >= room(s) ? 0 : earns(s) * fed(s)),
  done: (s) => s.halves === LAST && s.sheep >= room(s) - 1e-6,
  progress: (s) => (s.halves + Math.min(1, s.sheep / room(s))) / (LAST + 1),
  about(s, stat) {
    if (stat === 'wool') return ['Crumbs', ['Coming in', per(earns(s))], ['Trails open', `${s.trails.length}/${most(s)}`], ['Carried on each trip', fmt(load(s))]]
    return ['Sheep', ['Lambs', per(house.lambs(s))], s.sheep >= room(s) ? (s.halves < LAST ? 'The hole is full. Cut them in half and four times as many fit.' : 'The hole is full.') : 'Crumbs feed the lambs.']
  },
  gauge(id) {
    if (id === 'halve') return ['Room', room, fmt]
    if (id === 'legs') return ['Speed', (s) => 100 * 1.25 ** s.legs, share]
    if (id === 'bags') return ['Carried on each trip', (s) => load(s), (n) => dec(n)]
    if (id === 'extra') return ['Trails', most, fmt]
    return null
  },
}
