// The fourth act, in four sizes: planets, stars, the galaxies next door, then all of them. Each full one lets sheep leap further.
import { dec, fmt, has, hash, per, upgradeOffers, type Act, type Base, type Offer, type Upgrade, secs, share } from './act.ts'
import { FULL as WORLD } from './planet.ts'

/** A sheep on its way to a planet. Those that leave together keep to lanes of their own. */
export interface Shot { ax: number; ay: number; bx: number; by: number; to: number; all: number; left: number; lane: number; n: number }
/** Flies from one place to another and shows whatever it passes. */
export interface Probe { x: number; y: number; tx: number; ty: number }
/** `n` is how many sheep travel, counted in home planets or home galaxies. Between stars it is too few to notice. */
export interface Jump { from: number; to: number; left: number; n: number }
export interface Space extends Base {
  size: 0 | 1 | 2 | 3 // planets, stars, the galaxies next door, all galaxies
  body: number[] // how covered each planet is, 0 to 1. The sun is last.
  star: number[] // the same for stars, or for galaxies
  leaps: number // ready to go, the fraction being the next one
  shots: Shot[]
  jumps: Jump[]
  auto: number
  growth: number
  gifts: number[] // planets that have been covered, in order
  known: boolean[] // places that have been found
  seen: [number, number][] // where the dark has been lit up
  probes: Probe[]
  sent: number // probes launched by hand at this size
  seek: number
  roles: (Role | '')[] // what each galaxy next door does, once wrapped
  last: Role // the latest choice, which the next one copies
  comet: number // seconds until a comet comes by, or below 0 while it crosses
}

/** Looms pay, nurseries fill the others up, and springboards send leaps sooner and further. */
export type Role = 'loom' | 'nursery' | 'board'
export const ROLES: Role[] = ['loom', 'nursery', 'board']
export interface Near { name: string; x: number; y: number; area: number; shape: 'spiral' | 'ring' | 'oval' | 'tail' | 'cloud'; color: string; core: string }
export const NEAR: Near[] = [
  { name: 'Milky Way', x: -0.05, y: 0.1, area: 1, shape: 'spiral', color: '#8fa4d8', core: '#ffe9b0' },
  { name: 'Magellan', x: -0.2, y: 0.4, area: 0.3, shape: 'cloud', color: '#a9b8d8', core: '#e8e4ff' },
  { name: 'Triangulum', x: 0.22, y: -0.14, area: 0.6, shape: 'spiral', color: '#86b8c8', core: '#dff4ff' },
  { name: 'Andromeda', x: -0.34, y: -0.13, area: 2, shape: 'spiral', color: '#b69ad0', core: '#ffe0c8' },
  { name: 'Cigar', x: 0.26, y: 0.4, area: 3, shape: 'oval', color: '#d08a72', core: '#ffd08a' },
  { name: 'Sombrero', x: 0.5, y: 0.08, area: 8, shape: 'ring', color: '#cdb27c', core: '#fff0c8' },
  { name: 'Whirlpool', x: -0.05, y: -0.46, area: 10, shape: 'spiral', color: '#7cb4a8', core: '#e8ffd8' },
  { name: 'Pinwheel', x: -0.6, y: 0.2, area: 14, shape: 'spiral', color: '#88a0e0', core: '#ffffff' },
  { name: 'Sunflower', x: 0.42, y: -0.46, area: 20, shape: 'spiral', color: '#dcb458', core: '#8a5a3a' },
  { name: 'Tadpole', x: -0.4, y: 0.66, area: 30, shape: 'tail', color: '#8cc49a', core: '#e8ffd8' },
  { name: 'Cartwheel', x: 0.62, y: 0.52, area: 45, shape: 'ring', color: '#c88ab0', core: '#ffd0e0' },
  { name: 'Centaurus', x: -0.55, y: -0.58, area: 70, shape: 'oval', color: '#c0a890', core: '#fff0d8' },
  { name: 'Fornax', x: 0.86, y: -0.2, area: 110, shape: 'cloud', color: '#b88a70', core: '#ffc090' },
  { name: 'Virgo', x: 0.14, y: -0.84, area: 400, shape: 'oval', color: '#d8c8a8', core: '#ffffff' },
]
export interface Body { name: string; orbit: number; radius: number; area: number; color: string; shade: string }
export const BODIES: Body[] = [
  { name: 'Mercury', orbit: 0.19, radius: 0.02, area: 0.15, color: '#a89a90', shade: '#7d7069' },
  { name: 'Venus', orbit: 0.28, radius: 0.027, area: 0.9, color: '#e3bd74', shade: '#b98f4c' },
  { name: 'Home', orbit: 0.38, radius: 0.028, area: 1, color: '#4c86a8', shade: '#35617f' },
  { name: 'Mars', orbit: 0.48, radius: 0.023, area: 0.28, color: '#c9623f', shade: '#96432b' },
  { name: 'Jupiter', orbit: 0.62, radius: 0.055, area: 120, color: '#d3a577', shade: '#a87650' },
  { name: 'Saturn', orbit: 0.75, radius: 0.046, area: 83, color: '#dcc68d', shade: '#b09a63' },
  { name: 'Uranus', orbit: 0.86, radius: 0.035, area: 16, color: '#8fc9cf', shade: '#6399a5' },
  { name: 'Neptune', orbit: 0.96, radius: 0.034, area: 15, color: '#4f6fc4', shade: '#384f96' },
  { name: 'The sun', orbit: 0, radius: 0.085, area: 12000, color: '#ffd24a', shade: '#f2a531' },
]
const HOME = 2, SUN = BODIES.length - 1
const MERCURY = 0, VENUS = 1, MARS = 3, JUPITER = 4, SATURN = 5, URANUS = 6, NEPTUNE = 7
/** What a planet does for the flock once it is covered. */
export const GIFTS: Record<number, string> = {
  [MERCURY]: 'Leaps are ready twice as often', [VENUS]: 'Wool sells for double', [MARS]: 'Three more leaps can be saved up', [JUPITER]: 'Sheep grow huge, and three times as many go in each leap',
  [SATURN]: 'Every leap takes two more along', [URANUS]: 'Planets fill up twice as fast', [NEPTUNE]: 'A sheep leaps by itself every few seconds',
}
export const gave = (s: Space, i: number) => s.gifts.includes(i)
export const huge = (s: Space) => gave(s, JUPITER)
/** Big planets take longer. */
const PACE = [1.5, 1, 1, 1.4, 0.45, 0.5, 0.7, 0.7, 0.3]
export const place = (i: number, time: number) => {
  const { orbit } = BODIES[i], a = i * 2.4 + 0.6 + (orbit ? (0.016 / orbit ** 1.5) * time : 0)
  return { x: Math.cos(a) * orbit, y: Math.sin(a) * orbit }
}

const SYSTEM = BODIES.reduce((t, b) => t + b.area, 0) * WORLD
interface Web { at: [number, number][]; reach: number; each: number; from: number; home: number }
const galaxy: [number, number][] = [], cosmos: [number, number][] = []
for (let k = 0; galaxy.length < 230; k++) {
  const t = hash(k, 1), arm = (k % 2) * Math.PI, r = 0.13 + t * 0.85, a = arm + r * 5.2
  const x = Math.cos(a) * r + (hash(k, 2) - 0.5) * 0.17, y = Math.sin(a) * r + (hash(k, 3) - 0.5) * 0.17
  if (Math.hypot(x, y) > 0.1 && Math.hypot(x, y) < 1 && !galaxy.some(([u, v]) => Math.hypot(u - x, v - y) < 0.045)) galaxy.push([x, y])
}
for (let k = 0; cosmos.length < 170; k++) {
  const x = hash(k, 4) * 2 - 1, y = hash(k, 5) * 2 - 1
  if (Math.hypot(x, y) < 1 && !cosmos.some(([u, v]) => Math.hypot(u - x, v - y) < 0.075)) cosmos.push([x, y])
}
const closest = (list: [number, number][], x: number, y: number) =>
  list.reduce((b, p, i) => (Math.hypot(p[0] - x, p[1] - y) < Math.hypot(list[b][0] - x, list[b][1] - y) ? i : b), 0)
/** Stars, then galaxies. `from` is how many sheep one holds when the first arrive and `each` when it is full. */
export const WEBS: Web[] = [
  { at: galaxy, reach: 0.105, each: 1.7e24, from: SYSTEM, home: closest(galaxy, 0.55, 0.35) },
  { at: NEAR.map((n) => [n.x, n.y]), reach: 0.52, each: 230 * 1.7e24, from: 0, home: 0 },
  { at: cosmos, reach: 0.24, each: 2.3e34, from: 230 * 1.7e24 * NEAR.reduce((t, n) => t + n.area, 0), home: closest(cosmos, -0.1, 0.1) },
]
/** Stars this close to the middle are lost to the black hole until it is plugged. */
export const HOLE = 0.27
export const web = (s: Space) => WEBS[s.size - 1]
/** Some stars and galaxies burst when wrapped, and from some a sheep leaps twice as far. */
export type Odd = 'giant' | 'pulsar' | null
const ODD = WEBS.map(({ at, home }, w) => at.map((_, i): Odd => { const n = hash(i, 40 + w); return i === home || w === 1 ? null : n > 0.94 ? 'giant' : n < 0.06 ? 'pulsar' : null }))
export const odd = (s: Space, i: number) => ODD[s.size - 1][i]

// Probes, for each size: how far one flies, how far it sees, its speed, the price of the first and how much
// dearer they get with each place found. A probe that finds nothing never raises the price, so nobody can be priced out.
const PROBE = [
  { far: 0.75, sees: 0.16, speed: 0.1, wool: 2e15, dearer: 1.4, from: 4 },
  { far: 0.42, sees: 0.12, speed: 0.07, wool: 4e27, dearer: 1.02, from: 14 },
  { far: 0.7, sees: 0.2, speed: 0.08, wool: 1e31, dearer: 1.5, from: 4 },
  { far: 0.6, sees: 0.2, speed: 0.12, wool: 1e33, dearer: 1.03, from: 8 },
]
const spots = (s: Space): [number, number][] => (s.size ? web(s).at : BODIES.map((_, i) => { const p = place(i, s.time); return [p.x, p.y] as [number, number] }))
const held = (s: Space, i: number) => (s.size ? s.star[i] > 0 : s.body[i] >= 0.5 && i !== SUN)
export const probeSees = (s: Space) => PROBE[s.size].sees * (has(s, 'eyes') ? 1.4 : 1)
export const probeCost = (s: Space) => PROBE[s.size].wool * PROBE[s.size].dearer ** Math.max(0, s.known.length - unknown(s) - PROBE[s.size].from)
export const unknown = (s: Space) => s.known.filter((k) => !k).length
/** Lights up everything around a point. */
function reveal(s: Space, x: number, y: number, r: number) {
  spots(s).forEach(([u, v], i) => { if (!s.known[i] && Math.hypot(u - x, v - y) < r) s.known[i] = true })
  if (!s.seen.some(([u, v]) => Math.hypot(u - x, v - y) < r * 0.4)) s.seen.push([Math.round(x * 1e3) / 1e3, Math.round(y * 1e3) / 1e3])
}
/** Where a probe sent towards a point would start and end. */
export function flight(s: Space, x: number, y: number): Probe {
  let from: [number, number] = [0, 0], near = Infinity
  spots(s).forEach(([u, v], i) => { const d = Math.hypot(u - x, v - y); if (held(s, i) && d < near) { near = d; from = [u, v] } })
  const k = Math.min(1, PROBE[s.size].far / (near || 1))
  return { x: from[0], y: from[1], tx: from[0] + (x - from[0]) * k, ty: from[1] + (y - from[1]) * k }
}
/** Something not found yet and not too far, or null. Probes are not that clever, so they aim a little off. */
export function darkest(s: Space): [number, number] | null {
  const at = spots(s), mine = at.filter((_, i) => held(s, i)), r = probeSees(s)
  let best: [number, number] | null = null, near = Infinity
  at.forEach(([u, v], i) => {
    if (s.known[i] || s.probes.some((p) => Math.hypot(p.tx - u, p.ty - v) < r * 1.2)) return
    const d = Math.min(...mine.map(([a, b]) => Math.hypot(a - u, b - v))) + (lost(s, i) ? 9 : 0)
    if (d < near) { near = d; best = [u, v] }
  })
  const off = () => (Math.random() - 0.5) * r * 0.9
  return best && [best[0] + off(), best[1] + off()]
}
/** Launches a probe towards a point. Its price is paid by whoever calls. */
export function probe(s: Space, x: number, y: number) { s.probes.push(flight(s, x, y)) }
/** The same, from a tap on the dark. */
export function launch(s: Space, x: number, y: number) {
  const wool = probeCost(s)
  if (!unknown(s) || s.wool < wool) return false
  s.wool -= wool
  s.sent++
  probe(s, x, y)
  return true
}
const probeTile = (s: Space): Offer<Space>[] => (unknown(s) ? [{
  id: 'probe', name: 'Probe', effect: 'Finds what hides in the dark. A click on the dark sends one too. The price only goes up when one finds something', wool: probeCost(s), cheese: 0,
  buy: (s) => { const to = darkest(s) ?? darkest({ ...s, probes: [] }); s.sent++; if (to) probe(s, ...to) },
}] : [])
function fly(s: Space, dt: number) {
  for (const p of s.probes) {
    const d = Math.hypot(p.tx - p.x, p.ty - p.y), v = Math.min(d, PROBE[s.size].speed * (has(s, 'eyes') ? 1.4 : 1) * dt)
    if (d > 0) { p.x += ((p.tx - p.x) / d) * v; p.y += ((p.ty - p.y) / d) * v }
    reveal(s, p.x, p.y, probeSees(s))
  }
  s.probes = s.probes.filter((p) => Math.hypot(p.tx - p.x, p.ty - p.y) > 1e-6)
  // Curious sheep go looking on their own, and in the end there is no stopping them.
  const every = [Infinity, 9, 16, 8 / (1 + s.auto / 120)][s.size]
  const lookout = has(s, 'seekers') || ((s.size === 3 || (s.size === 1 && bare(s) <= 8)) && unknown(s) > 0 && !s.star.some((f, i) => f === 0 && s.known[i]))
  if (lookout && (s.seek += dt) > every) { s.seek = 0; const to = darkest(s); if (to) probe(s, ...to) }
}

const UPGRADES: Upgrade[] = [
  { id: 'eyes', name: 'Bigger dish', effect: 'Probes fly faster and see 40% further', wool: 3e28, at: 105 },
  { id: 'seekers', name: 'Curious sheep', effect: 'Probes launch themselves, for free', wool: 1e30, at: 124 },
  { id: 'spring', name: 'Springs', effect: 'Leaps fly twice as fast and take one more along', wool: 4e15, at: 2 },
  { id: 'three', name: 'Leap in threes', effect: 'Two friends go along', wool: 8e15, at: 3 },
  { id: 'thick', name: 'Thicker fleece', effect: 'Planets fill up twice as fast', wool: 30e15, at: 4 },
  { id: 'sling', name: 'Slingshot', effect: 'Leaps are ready three times as often', wool: 0, sheep: 12e12, at: 5, not: 'nest' },
  { id: 'nest', name: 'Straw', effect: 'Planets fill up 60% faster and wool pays 50% more', wool: 0, sheep: 12e12, at: 5, not: 'sling' },
  { id: 'nav', name: 'Star charts', effect: 'Sheep leap on their own, for free', wool: 45e15, at: 5 },
  { id: 'shades', name: 'Sunglasses', effect: 'Sheep can land on the sun', wool: 240e15, at: 9 },
  { id: 'far', name: 'Run-up', effect: 'Leaps between stars reach 50% further', wool: 1.5e29, at: 112 },
  { id: 'quick', name: 'Night flights', effect: 'Sheep fly to nearby stars without being sent', wool: 9e29, at: 118 },
  { id: 'long', name: 'Long legs, longer', effect: 'Leaps reach 80% further', wool: 0, sheep: 5 * 1.7e24, at: 125, not: 'crowd' },
  { id: 'crowd', name: 'Crowding', effect: 'Four times as many night flights, and wool pays 60% more', wool: 0, sheep: 5 * 1.7e24, at: 125, not: 'long' },
  { id: 'loom3', name: 'Dark wool', effect: 'Nobody can see it. Sells for triple', wool: 2.5e30, at: 132 },
  { id: 'hush', name: 'Hush', effect: 'One landing in three sends a sheep straight on to the next galaxy', wool: 1.5e41, at: 325 },
  { id: 'wings', name: 'Woolly wings', effect: 'Galaxies fill up twice as fast', wool: 6e31, at: 202 },
  { id: 'convoy', name: 'Convoys', effect: 'Three times as many sheep in every leap', wool: 1.8e32, at: 204 },
  { id: 'lens', name: 'Bent light', effect: 'Leaps reach 35% further and take three times as many', wool: 0, sheep: 3 * 230 * 1.7e24, at: 205, not: 'swarm' },
  { id: 'swarm', name: 'Swarms', effect: 'Galaxies fill up 30% faster', wool: 0, sheep: 3 * 230 * 1.7e24, at: 205, not: 'lens' },
  { id: 'scouts', name: 'Scouts', effect: 'A sheep leaps by itself every few seconds', wool: 6e32, at: 207 },
  { id: 'yarn', name: 'Cosmic yarn', effect: 'Wool sells for triple', wool: 3e32, at: 204 },
  { id: 'gather', name: 'Gathering', effect: 'Galaxies fill up twice as fast', wool: 4e33, at: 208 },
  { id: 'echo', name: 'Echo', effect: 'Galaxies send out sheep three times as often', wool: 2e40, at: 308 },
  { id: 'thread', name: 'Loose threads', effect: 'Leaps reach 40% further', wool: 6e40, at: 315 },
  { id: 'plug', name: 'Very large sock', effect: 'Plugs the black hole. The stars around it are safe to land on', wool: 1.8e31, at: 175 },
]

export function newSpace(day: number, wool: number): Space {
  // Everybody has heard of the neighbours.
  const known = BODIES.map((_, i) => [VENUS, HOME, MARS, SUN].includes(i))
  return { day, time: 0, wool, upgrades: [], known, seen: [[0, 0]], probes: [], sent: 0, seek: 0, size: 0, body: BODIES.map((_, i) => (i === HOME ? 1 : 0)), star: [], leaps: 2, shots: [], jumps: [], auto: 0, growth: 0, gifts: [], roles: [], last: 'loom', comet: 50 }
}

export const maxLeaps = (s: Space) => (gave(s, MARS) ? 6 : 3)
/** How many galaxies next door do one thing. They keep doing it out among the rest. */
export const doing = (s: Space, r: Role) => s.roles.filter((x) => x === r).length
export const LOOM = 1, NURSERY = 0.18, BOARD = 0.3, FURTHER = 0.08
export const leapEvery = (s: Space) => [3, 24, 12, 30][s.size] / (1 + doing(s, 'board') * BOARD) / (has(s, 'sling') ? 3 : 1) / (gave(s, MERCURY) ? 2 : 1)
/** Sheep double and double again until they start to run out of room. */
const breed = (c: number, rate: number, dt: number) => (c > 0 ? Math.min(1, c + rate * dt * (c < 0.5 ? c : 1.06 - c)) : 0)
const fillRate = (s: Space) => 0.025 * (gave(s, URANUS) ? 2 : 1) * (has(s, 'thick') ? 2 : 1) * (has(s, 'nest') ? 1.6 : 1)
export const reach = (s: Space) => web(s).reach * (s.size === 1 && has(s, 'far') ? 1.5 : 1) * (s.size === 1 && has(s, 'long') ? 1.8 : 1) *
  (s.size === 2 ? (has(s, 'lens') ? 1.35 : 1) * (1 + doing(s, 'board') * FURTHER) : 1) * (s.size === 3 && has(s, 'thread') ? 1.4 : 1)
export const lost = (s: Space, i: number) => s.size === 1 && !has(s, 'plug') && Math.hypot(...web(s).at[i]) < HOLE
/** Home starts out with everything there was so far. Anywhere else a few arrive and multiply. */
const inWeb = (s: Space, fill: number, i: number) => { const { from, each, home } = web(s); return i === home && fill > 0 ? from * (each / from) ** fill : each * fill ** 3 }
const flock = (s: Space) => (s.size === 2 ? s.star.reduce((t, f, i) => t + f * NEAR[i].area, s.jumps.reduce((t, j) => t + j.n, 0)) * web(s).each : s.size ? s.star.reduce((t, f, i) => t + inWeb(s, f, i), 0) : s.body.reduce((t, c, i) => t + c * BODIES[i].area, s.shots.reduce((t, v) => t + v.n, 0)) * WORLD)
const woolRate = (s: Space) => flock(s) * 40 * (has(s, 'loom3') ? 3 : 1) * (has(s, 'nest') ? 1.5 : 1) * (gave(s, VENUS) ? 2 : 1) * (has(s, 'yarn') ? 3 : 1) * (has(s, 'crowd') ? 1.6 : 1) * (1 + doing(s, 'loom') * LOOM)
/** How fast sheep breed in a galaxy next door, bigger ones being slower. */
export const galaxyFill = (s: Space, i: number) => 0.015 / NEAR[i].area ** 0.17 * (1 + doing(s, 'nursery') * NURSERY) * (has(s, 'wings') ? 2 : 1) * (has(s, 'swarm') ? 1.3 : 1) * (has(s, 'gather') ? 2 : 1)
const room = (s: Space) => (s.size === 2 ? WEBS[2].from : s.size
  ? web(s).at.reduce((t, _, i) => t + (lost(s, i) ? 0 : web(s).each), 0)
  : BODIES.reduce((t, b, i) => t + (i === SUN && !has(s, 'shades') ? 0 : b.area), 0) * WORLD)
export const canLand = (s: Space, i: number) => i !== SUN || has(s, 'shades')

const speed = (s: Space) => (has(s, 'spring') ? 0.5 : 0.25)
/** The covered planet nearest to a point, other than the one being leapt to. */
export function launchPad(s: Space, x: number, y: number, to = -1) {
  let best = to === HOME ? -1 : HOME, near = Infinity
  s.body.forEach((c, i) => {
    if (c < 0.5 || i === SUN || i === to) return
    const p = place(i, s.time), d = Math.hypot(p.x - x, p.y - y)
    if (d < near) { near = d; best = i }
  })
  return best
}
/** Sheep only move: what lands somewhere has left somewhere else. This is the share of a place that goes with each sheep that leaps. */
const SHARE = 0.02, SHARE_FAR = 0.03, STAY = 0.3
/** How many go along, leaving some behind and never more than fit. */
const load = (c: number, area: number, share: number, to: number, room: number) => Math.max(0, Math.min(c * share, c - STAY) * area < (1 - to) * room ? Math.min(c * share, c - STAY) * area : (1 - to) * room)
/** What a leap to planet i takes from where, or null. */
export function cargo(s: Space, i: number) {
  const way = course(s, i)
  if (!way) return null
  const many = 1 + (has(s, 'spring') ? 1 : 0) + (has(s, 'three') ? 2 : 0) + (gave(s, SATURN) ? 2 : 0)
  return { ...way, many, n: load(s.body[way.pad], BODIES[way.pad].area, SHARE * many * (huge(s) ? 3 : 1), s.body[i], BODIES[i].area) }
}
/** The same for a jump between the galaxies next door. */
export const cargoFar = (s: Space, from: number, i: number) => load(s.star[from], NEAR[from].area, SHARE_FAR * (has(s, 'convoy') ? 3 : 1) * (has(s, 'lens') ? 3 : 1), s.star[i], NEAR[i].area)
function jumpFar(s: Space, from: number, to: number) {
  const n = cargoFar(s, from, to)
  if (n <= 0) return false
  s.star[from] -= n / NEAR[from].area
  s.jumps.push({ from, to, left: JUMP_SECONDS, n })
  return true
}
/** Where a leap to planet i starts and where it meets the planet, or null with nowhere to leap from. */
export function course(s: Space, i: number) {
  let to = place(i, s.time), from = to, all = 0, pad = -1
  for (let k = 0; k < 6; k++) {
    pad = launchPad(s, to.x, to.y, i)
    if (pad < 0) return null
    from = place(pad, s.time)
    all = Math.max(0.5, Math.hypot(to.x - from.x, to.y - from.y) / speed(s))
    to = place(i, s.time + all)
  }
  return { from, to, all, pad }
}
/** Sends sheep to planet i. All of them get there. */
export function leapTo(s: Space, i: number, free = false) {
  if (s.size || s.body[i] >= 1 || !canLand(s, i) || (!free && s.leaps < 1)) return false
  const way = cargo(s, i)
  if (!way || way.n <= 0) return false
  if (!free) s.leaps--
  const { many } = way
  s.body[way.pad] -= way.n / BODIES[way.pad].area
  for (let n = 0; n < many; n++) s.shots.push({ ax: way.from.x, ay: way.from.y, bx: way.to.x, by: way.to.y, to: i, all: way.all, left: way.all, lane: n - (many - 1) / 2, n: way.n / many })
  return true
}
export const wanting = (s: Space) => s.body.map((c, i) => [c, i]).filter(([c, i]) => c < 1 && i !== HOME && !gave(s, i) && s.known[i] && canLand(s, i)).sort((a, b) => a[0] - b[0]).map(([, i]) => i)

const JUMP_SECONDS = 1.2
/** Sends sheep to star i, up to three times further than they go alone. */
export function jumpTo(s: Space, i: number) {
  if (!s.size || s.leaps < 1 || !s.known[i] || s.star[i] >= (s.size === 2 ? 1 : 1e-9) || lost(s, i) || (s.size !== 2 && s.jumps.some((j) => j.to === i))) return false
  const from = nearestFull(s, i)
  if (from < 0) return false
  if (s.size === 2) { if (!jumpFar(s, from, i)) return false } else s.jumps.push({ from, to: i, left: JUMP_SECONDS, n: 0 })
  s.leaps--
  return true
}
export function nearestFull(s: Space, i: number) {
  const { at } = web(s)
  let best = -1, near = Infinity
  s.star.forEach((f, j) => {
    const d = j !== i && (f >= 1 || (s.size === 2 && s.roles[j] && f > STAY + 0.05)) ? Math.hypot(at[j][0] - at[i][0], at[j][1] - at[i][1]) : Infinity
    if (d < near && d < reach(s) * (s.size === 2 ? 1 : 3) * (odd(s, j) === 'pulsar' ? 2 : 1)) { near = d; best = j }
  })
  return best
}

function tick(s: Space, dt: number) {
  s.time += dt
  s.wool += woolRate(s) * dt
  s.leaps = Math.min(maxLeaps(s), s.leaps + dt / leapEvery(s))
  if ((s.comet -= dt) < -COMET_SECONDS) s.comet = 70 + Math.random() * 40
  fly(s, dt)
  const before = flock(s), size = s.size
  if (!s.size) {
    for (const shot of s.shots) if ((shot.left -= dt) <= 0) s.body[shot.to] = Math.min(1, s.body[shot.to] + shot.n / BODIES[shot.to].area)
    s.shots = s.shots.filter((v) => v.left > 0)
    s.body = s.body.map((c, i) => breed(c, fillRate(s) * PACE[i], dt))
    s.body.forEach((c, i) => { if (c >= 1 && i !== HOME && i !== SUN && !gave(s, i)) s.gifts.push(i) })
    if ((has(s, 'nav') || gave(s, NEPTUNE)) && (s.auto += dt * ((has(s, 'nav') ? 1 : 0) + (gave(s, NEPTUNE) ? 1 : 0))) > 2.5) {
      s.auto = 0
      const i = wanting(s)[0]
      if (i !== undefined) leapTo(s, i, true)
    }
    // Planets that were covered once count, even if some have just left.
    if (s.body[SUN] >= 1 && s.body.every((_, i) => i === HOME || i === SUN || gave(s, i))) grow(s, 1)
  } else if (s.size === 2) {
    for (const j of s.jumps) if ((j.left -= dt) <= 0) s.star[j.to] = Math.min(1, s.star[j.to] + j.n / NEAR[j.to].area)
    s.jumps = s.jumps.filter((j) => j.left > 0)
    for (let i = 0; i < NEAR.length; i++) if (s.star[i] > 0) {
      s.star[i] = breed(s.star[i], galaxyFill(s, i), dt)
      if (s.star[i] >= 1 && !s.roles[i]) s.roles[i] = s.last
    }
    if (has(s, 'scouts') && (s.auto += dt) > 4) {
      s.auto = 0
      const i = s.star.map((f, i) => [f, i]).filter(([f, i]) => f < 1 && !s.roles[i] && s.known[i] && nearestFull(s, i) >= 0).sort((a, b) => a[0] - b[0])[0]?.[1]
      if (i !== undefined) jumpFar(s, nearestFull(s, i), i)
    }
    if (s.roles.every((r) => r)) grow(s, 3)
  } else {
    const { at } = web(s), R = reach(s), full: number[] = []
    s.star.forEach((f, i) => { if (f >= 1) full.push(i) })
    // Out among the galaxies nobody has to be sent any more, and it only gets quicker.
    const eager = s.size === 3 ? (0.000025 + s.auto * 0.0000002) * (has(s, 'echo') ? 3 : 1) : (has(s, 'quick') ? 0.0016 : 0) * (has(s, 'crowd') ? 4 : 1)
    s.auto += dt
    // Everybody makes for the last few, so that the end does not hang on one of them.
    const rush = Math.max(1, 30 / Math.max(1, bare(s)))
    for (let i = 0; i < at.length; i++) {
      if (s.star[i] >= 1) continue
      if (s.star[i] > 0) { s.star[i] = Math.min(1, s.star[i] + dt / (s.size === 1 ? 15 : 8)); if (s.star[i] >= 1 && odd(s, i) === 'giant') burst(s, i); continue }
      if (lost(s, i) || !s.known[i]) continue
      const close = full.filter((j) => Math.hypot(at[j][0] - at[i][0], at[j][1] - at[i][1]) < R * (odd(s, j) === 'pulsar' ? 2 : 1))
      // With a run-up some of them make it across the dark between the arms.
      if (!close.length && (has(s, 'quick') || s.size === 3) && Math.random() < 0.004 * rush * dt && !s.jumps.some((j) => j.to === i)) { const from = nearestFull(s, i); if (from >= 0) s.jumps.push({ from, to: i, left: JUMP_SECONDS, n: 0 }) }
      if (close.length && Math.random() < eager * rush * close.length * dt && !s.jumps.some((j) => j.to === i))
        s.jumps.push({ from: close[Math.floor(Math.random() * close.length)], to: i, left: JUMP_SECONDS, n: 0 })
    }
    const down = s.jumps.filter((j) => (j.left -= dt) <= 0)
    s.jumps = s.jumps.filter((j) => j.left > 0)
    for (const j of down) {
      s.star[j.to] = Math.max(s.star[j.to], 0.01)
      if (!has(s, 'hush') || Math.random() > 1 / 3) continue
      const gap = (i: number) => Math.hypot(at[i][0] - at[j.to][0], at[i][1] - at[j.to][1])
      const next = at.map((_, i) => i).filter((i) => s.star[i] === 0 && s.known[i] && gap(i) < R && !s.jumps.some((o) => o.to === i)).sort((a, b) => gap(a) - gap(b))[0]
      if (next !== undefined) s.jumps.push({ from: j.to, to: next, left: JUMP_SECONDS, n: 0 })
    }
    if (s.size === 1 && s.star.every((f) => f >= 1)) grow(s, 2)
  }
  if (size === s.size) s.growth += ((flock(s) - before) / dt - s.growth) * Math.min(1, dt)
}

/** Places nobody has reached yet, leaving out what the black hole keeps. */
export const bare = (s: Space) => s.star.reduce((n, f, i) => n + (f === 0 && !lost(s, i) ? 1 : 0), 0)

/** Sheep fly out from it to every bare place around. */
export const BLAST = 0.27
function burst(s: Space, from: number) {
  const { at } = web(s)
  at.forEach((p, to) => { if (s.star[to] === 0 && !lost(s, to) && Math.hypot(p[0] - at[from][0], p[1] - at[from][1]) < BLAST && !s.jumps.some((j) => j.to === to)) { s.known[to] = true; s.jumps.push({ from, to, left: JUMP_SECONDS, n: 0 }) } })
}

export const COMET_SECONDS = 16
/** Where the comet is while it crosses, on the plane, or null. */
export function cometAt(s: Space) {
  if (s.comet >= 0) return null
  const k = -s.comet / COMET_SECONDS, tilt = Math.sin(s.gifts.length + Math.floor(s.time / 60)) * 0.5
  return { x: 1.05 - 2.1 * k, y: tilt * (1 - 2 * k) - 0.35 * Math.sin(k * Math.PI) }
}
export const cometWool = (s: Space) => woolRate(s) * 30
/** Stops the comet: its fleece is sold and every leap is ready at once. */
export function catchComet(s: Space) {
  if (s.comet >= 0) return 0
  const got = cometWool(s)
  s.wool += got
  s.leaps = maxLeaps(s)
  s.comet = 70 + Math.random() * 40
  return got
}

function grow(s: Space, size: 1 | 2 | 3) {
  s.size = size
  s.shots = []; s.jumps = []; s.auto = 0; s.growth = 0
  s.star = web(s).at.map((_, i) => (i === web(s).home ? (size === 2 ? 1 : 0.01) : 0))
  s.probes = []; s.seen = []; s.sent = 0; s.seek = 0
  s.known = s.star.map((f) => f > 0)
  reveal(s, ...web(s).at[web(s).home], [0, 0.17, 0.4, 0.3][size])
  // Ours comes wrapped, and starts out as a loom.
  if (size === 2) s.roles = NEAR.map((_, i) => (i ? '' : 'loom'))
}

const progress = (s: Space) => (s.size ? s.size * 100 - 1 + s.star.filter((f) => f > 0).length : s.body.filter((c) => c > 0).length + (s.body.slice(0, SUN).every((c) => c > 0) ? 1 : 0))
const count = (s: Space) => s.star.filter((f) => f >= 1).length

export const space: Act<Space> = {
  tick, room,
  offers: (s): Offer<Space>[] => [...probeTile(s), ...upgradeOffers(s, UPGRADES.filter((u) => s.size === Math.floor(u.at / 100)), progress(s))],
  cheese: () => 0, payCheese: () => {}, cheeseRate: () => null,
  spare: (s) => (s.size === 1 || s.size === 3 ? s.star.filter((f, i) => f >= 1 && i !== web(s).home).length * web(s).each * 0.6 : flock(s) * 0.6),
  paySheep(s, n) {
    const keep = 1 - n / flock(s)
    if (!s.size) { s.body = s.body.map((c) => c * keep); return }
    // The galaxies next door keep their work while they fill up again.
    if (s.size === 2) { s.star = s.star.map((f) => f * keep); return }
    const full = s.star.map((f, i) => [f, i]).filter(([f, i]) => f >= 1 && i !== web(s).home).map(([, i]) => i)
    for (let k = Math.round(n / web(s).each); k > 0 && full.length; k--) s.star[full.splice(Math.floor(Math.random() * full.length), 1)[0]] = 0
  },
  sheep: flock,
  lambs: (s) => s.growth,
  progress: (s) => (s.size + (s.size ? count(s) / s.star.length : s.body.slice(0, SUN).reduce((a, b, i) => a + (gave(s, i) ? 1 : b), 0) / SUN)) / 4,
  done: (s) => s.size === 3 && s.star.every((f) => f >= 1),
  about(s, stat) {
    if (stat === 'wool') return ['Wool', [['The solar system brings in', 'The galaxy brings in', 'The galaxies bring in', 'The universe brings in'][s.size], per(woolRate(s))]]
    return ['Sheep', ['Spreading', per(s.growth)], s.size ? [s.size === 1 ? 'Stars wrapped' : 'Galaxies wrapped', `${count(s)}/${s.star.length}`] : ['Planets covered', `${s.body.slice(0, SUN).filter((c, i) => c >= 1 || i === HOME || gave(s, i)).length}/${SUN}`]]
  },
  also: (id) => (id === 'nest' ? ['Wool', (s) => woolRate(s), per] : null),
  gauge(id) {
    if (id === 'thick' || id === 'nest') return ['Sheep double every', (s) => Math.LN2 / fillRate(s), secs]
    if (id === 'sling') return ['Wait between leaps', (s) => leapEvery(s), secs]
    if (id === 'spring') return ['Length of a long leap', (s) => 1 / speed(s), secs]
    if (id === 'nav') return ['A free leap every', (s) => (has(s, 'nav') ? 2.5 / (gave(s, NEPTUNE) ? 2 : 1) : 0), secs, 'new']
    if (id === 'far' || id === 'long' || id === 'lens' || id === 'thread') return ['Reach', (s) => (reach(s) / web(s).reach) * 100, share]
    if (id === 'probe') return ['Still in the dark', (s) => unknown(s), fmt]
    if (id === 'eyes') return ['A probe sees', (s) => (probeSees(s) / PROBE[s.size].sees) * 100, share]
    if (id === 'wings' || id === 'swarm' || id === 'gather') return ['Sheep double every', (s) => Math.LN2 / galaxyFill(s, 0), secs]
    if (id === 'convoy') return ['Share of a galaxy per leap', (s) => SHARE_FAR * 100 * (has(s, 'convoy') ? 3 : 1), (n) => `${dec(n)}%`]
    if (id === 'three') return ['Sheep per leap', (s) => (has(s, 'three') ? 3 : 1), fmt]
    if (id === 'loom3' || id === 'yarn') return ['Wool', (s) => woolRate(s), per]
    if (id === 'shades' || id === 'plug') return ['Room', (s) => room(s), fmt]
    return null
  },
}
