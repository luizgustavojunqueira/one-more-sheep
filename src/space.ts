// The fourth act, in four sizes: planets, stars, the galaxies next door, then all of them. Each full one lets sheep leap further.
import { dec, fmt, has, hash, nearest, NO_CHEESE, per, upgradeOffers, type Act, type Base, type Offer, type Upgrade, secs, share } from './act.ts'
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
  brood?: number // how near the next sheep is to leaving a nest
  comet: number // seconds until a comet comes by, or below 0 while it crosses
}

/** Looms pay, and nurseries fill the others up. */
export type Role = 'loom' | 'nursery'
export const ROLES: Role[] = ['loom', 'nursery']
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
/** For each place, the ones closer than `r`. Kept, because it is asked for every frame. */
let ring: { at: Web['at']; r: number; near: number[][] } | null = null
function around(at: Web['at'], r: number) {
  if (ring?.at !== at || ring.r !== r) ring = { at, r, near: at.map(([x, y]) => at.map((_, j) => j).filter((j) => Math.hypot(at[j][0] - x, at[j][1] - y) < r)) }
  return ring.near
}
export const web = (s: Space) => WEBS[s.size - 1]
/** Some stars and galaxies burst when wrapped. */
const GIANTS = WEBS.map(({ at, home }, w) => at.map((_, i) => i !== home && w !== 1 && hash(i, 40 + w) > 0.94))
export const giant = (s: Space, i: number) => GIANTS[s.size - 1][i]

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
export const probeSees = (s: Space) => PROBE[s.size].sees * (has(s, 'seekers') ? 1.4 : 1)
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
  at.forEach(([a0, b0], i) => {
    // Planets do not wait, so it is sent to where this one will be by then.
    let u = a0, v = b0
    if (!s.size) for (let k = 0; k < 3; k++) { const f = flight(s, u, v), p = place(i, s.time + Math.hypot(f.tx - f.x, f.ty - f.y) / PROBE[0].speed); u = p.x; v = p.y }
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
    const d = Math.hypot(p.tx - p.x, p.ty - p.y), v = Math.min(d, PROBE[s.size].speed * (has(s, 'seekers') ? 1.4 : 1) * dt)
    if (d > 0) { p.x += ((p.tx - p.x) / d) * v; p.y += ((p.ty - p.y) / d) * v }
    reveal(s, p.x, p.y, probeSees(s))
  }
  s.probes = s.probes.filter((p) => Math.hypot(p.tx - p.x, p.ty - p.y) > 1e-6)
  // What was lit up once stays watched, and a planet that comes by is found.
  if (!s.size && unknown(s)) spots(s).forEach(([u, v], i) => { if (!s.known[i] && s.seen.some(([x, y]) => Math.hypot(u - x, v - y) < probeSees(s))) s.known[i] = true })
  // Curious sheep go looking on their own, and in the end there is no stopping them.
  const every = [Infinity, 9, 16, 8 / (1 + s.auto / 120)][s.size]
  const lookout = has(s, 'seekers') || ((s.size === 3 || (s.size === 1 && bare(s) <= 8)) && unknown(s) > 0 && !s.star.some((f, i) => f === 0 && s.known[i]))
  if (lookout && (s.seek += dt) > every) { s.seek = 0; const to = darkest(s); if (to) probe(s, ...to) }
}

const UPGRADES: Upgrade[] = [
  { id: 'seekers', name: 'Curious sheep', effect: 'Sheep fly the probes. They leave on their own for free, go faster and see 40% further', wool: 2e29, at: 113 },
  { id: 'three', name: 'Springs', effect: 'Three friends go along on every leap, and they fly twice as fast', wool: 6e15, at: 2 },
  { id: 'thick', name: 'Thicker fleece', effect: 'Planets fill up twice as fast', wool: 30e15, at: 4 },
  { id: 'sling', name: 'Slingshot', effect: 'Leaps are ready three times as often. You can use them all right now', wool: 0, sheep: 12e12, at: 5, not: 'nest' },
  { id: 'nest', name: 'Straw', effect: 'Every covered planet becomes a nest, and sends its lambs on by itself every five seconds', wool: 0, sheep: 12e12, at: 5, not: 'sling' },
  { id: 'nav', name: 'Star charts', effect: 'Sheep leap on their own, for free', wool: 45e15, at: 5 },
  { id: 'shades', name: 'Sunglasses', effect: 'Sheep can land on the sun', wool: 240e15, at: 9 },
  { id: 'far', name: 'Run-up', effect: 'Leaps between stars reach 50% further, and light up the dark where they land', wool: 1.5e29, at: 112 },
  { id: 'quick', name: 'Night flights', effect: 'Sheep fly to nearby stars without being sent', wool: 9e29, at: 118 },
  { id: 'long', name: 'Long legs, longer', effect: 'Leaps are ready three times as often, and wrap every star they pass over, even the ones nobody had found', wool: 0, sheep: 5 * 1.7e24, at: 125, not: 'crowd' },
  { id: 'crowd', name: 'Crowding', effect: 'Night flights leave in flocks of four, and wool pays 60% more', wool: 0, sheep: 5 * 1.7e24, at: 125, not: 'long' },
  { id: 'loom3', name: 'Dark wool', effect: 'Nobody can see it. Sells for triple', wool: 2.5e30, at: 132 },
  { id: 'hush', name: 'Hush', effect: 'Every landing sends a sheep straight on to the next galaxy. Nobody makes a sound', wool: 1.5e41, at: 325 },
  { id: 'wings', name: 'Woolly wings', effect: 'Galaxies grow wings and fill up three times as fast', wool: 6e31, at: 203 },
  { id: 'lens', name: 'Bent light', effect: 'Leaps reach any galaxy you have found. Bent light shows every sheep three times, so three land for each one that leaves', wool: 0, sheep: 1.2 * 230 * 1.7e24, at: 202, not: 'swarm' },
  { id: 'swarm', name: 'Swarms', effect: 'A galaxy that fills up bursts, and sends a swarm of lambs to the three nearest', wool: 0, sheep: 1.2 * 230 * 1.7e24, at: 202, not: 'lens' },
  { id: 'scouts', name: 'Scouts', effect: 'Sheep leap by themselves every few seconds, and have lambs on the way: two land for each one that leaves', wool: 4e31, at: 203 },
  { id: 'yarn', name: 'Cosmic yarn', effect: 'Threads tie wrapped galaxies together. Wool sells for triple, and sheep walk along them to the next', wool: 8e31, at: 204 },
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
export const LOOM = 1, NURSERY = 0.18
export const leapEvery = (s: Space) => [3, 24, 12, 30][s.size] / (has(s, 'sling') ? 3 : 1) / (s.size === 1 && has(s, 'long') ? 3 : 1) / (gave(s, MERCURY) ? 2 : 1)
/** Sheep double and double again until they start to run out of room. */
const breed = (c: number, rate: number, dt: number) => (c > 0 ? Math.min(1, c + rate * dt * (c < 0.5 ? c : 1.06 - c)) : 0)
const fillRate = (s: Space) => 0.025 * (gave(s, URANUS) ? 2 : 1) * (has(s, 'thick') ? 2 : 1)
export const reach = (s: Space) => web(s).reach * (s.size === 1 && has(s, 'far') ? 1.5 : 1) * (s.size === 1 && has(s, 'long') ? 1.2 : 1) *
  (s.size === 2 && has(s, 'lens') ? 9 : 1) * (s.size === 3 && has(s, 'yarn') ? 1.4 : 1)
export const lost = (s: Space, i: number) => s.size === 1 && !has(s, 'plug') && Math.hypot(...web(s).at[i]) < HOLE
/** Home starts out with everything there was so far. Anywhere else a few arrive and multiply. */
const inWeb = (s: Space, fill: number, i: number) => { const { from, each, home } = web(s); return i === home && fill > 0 ? from * (each / from) ** fill : each * fill ** 3 }
const flock = (s: Space) => (s.size === 2 ? s.star.reduce((t, f, i) => t + f * NEAR[i].area, s.jumps.reduce((t, j) => t + j.n, 0)) * web(s).each : s.size ? s.star.reduce((t, f, i) => t + inWeb(s, f, i), 0) : s.body.reduce((t, c, i) => t + c * BODIES[i].area, s.shots.reduce((t, v) => t + v.n, 0)) * WORLD)
const woolRate = (s: Space) => flock(s) * 40 * (has(s, 'loom3') ? 3 : 1) * (gave(s, VENUS) ? 2 : 1) * (has(s, 'yarn') ? 3 : 1) * (has(s, 'crowd') ? 1.6 : 1) * (1 + doing(s, 'loom') * LOOM)
/** How fast sheep breed in a galaxy next door, bigger ones being slower. */
export const galaxyFill = (s: Space, i: number) => 0.011 / NEAR[i].area ** 0.17 * (1 + doing(s, 'nursery') * NURSERY) * (has(s, 'wings') ? 3 : 1)
/** Room in the places found so far. What is still in the dark does not count until a probe gets there. */
const room = (s: Space) => {
  const found = (i: number) => s.known[i] || (s.size ? s.star[i] : s.body[i]) > 0
  if (!s.size) return BODIES.reduce((t, b, i) => t + (found(i) && canLand(s, i) ? b.area : 0), 0) * WORLD
  return web(s).at.reduce((t, _, i) => t + (found(i) && !lost(s, i) ? (s.size === 2 ? NEAR[i].area : 1) : 0), 0) * web(s).each
}
export const canLand = (s: Space, i: number) => i !== SUN || has(s, 'shades')

const speed = (s: Space) => (has(s, 'three') ? 0.5 : 0.25)
/** Sheep only move: what lands somewhere has left somewhere else. This is the share of a place that goes with each sheep that leaps. */
const SHARE = 0.02, SHARE_FAR = 0.03, STAY = 0.3
/** How many go along, leaving some behind and never more than fit. */
const load = (c: number, area: number, share: number, to: number, room: number) => Math.max(0, Math.min(c * share, c - STAY) * area < (1 - to) * room ? Math.min(c * share, c - STAY) * area : (1 - to) * room)
const friends = (s: Space) => 1 + (has(s, 'three') ? 3 : 0) + (gave(s, SATURN) ? 2 : 0)
const cargoFrom = (s: Space, pad: number, i: number) => load(s.body[pad], BODIES[pad].area, SHARE * friends(s) * (huge(s) ? 3 : 1), s.body[i], BODIES[i].area)
/** The covered planet that can send the most sheep to planet i, and of those that can send as many, the nearest. */
function launchPad(s: Space, i: number) {
  const to = place(i, s.time)
  let best = -1, most = 0, near = Infinity
  s.body.forEach((c, k) => {
    if ((c < 0.5 && k !== HOME && !gave(s, k)) || k === SUN || k === i) return
    const p = place(k, s.time), d = Math.hypot(p.x - to.x, p.y - to.y), n = cargoFrom(s, k, i)
    if (n > most * 1.001 || (n > most * 0.999 && d < near)) { most = Math.max(most, n); near = d; best = k }
  })
  return best
}
/** What a leap to planet i takes from where, or null. */
export function cargo(s: Space, i: number) {
  const way = course(s, i)
  if (!way) return null
  return { ...way, many: friends(s), n: cargoFrom(s, way.pad, i) }
}
/** The same for a jump between the galaxies next door. */
export const cargoFar = (s: Space, from: number, i: number) => load(s.star[from], NEAR[from].area, SHARE_FAR * (has(s, 'scouts') || has(s, 'lens') ? 3 : 1), s.star[i], NEAR[i].area)
/** How many land for each sheep that leaves a galaxy. */
export const copies = (s: Space) => (has(s, 'scouts') ? 2 : 1) * (has(s, 'lens') ? 3 : 1)
function jumpFar(s: Space, from: number, to: number, born = 0) {
  const room = (1 - s.star[to]) * NEAR[to].area, went = born ? 0 : Math.min(cargoFar(s, from, to), Math.max(0, s.star[from] - STAY) * NEAR[from].area), n = Math.min(room, born ? born * NEAR[to].area : went * copies(s))
  if (n <= 0) return false
  s.star[from] -= went / NEAR[from].area
  s.jumps.push({ from, to, left: JUMP_SECONDS, n })
  return true
}
/** Where a leap to planet i starts and where it meets the planet, or null with nowhere to leap from. */
export function course(s: Space, i: number) {
  const pad = launchPad(s, i)
  if (pad < 0) return null
  const from = place(pad, s.time)
  let to = place(i, s.time), all = 0
  for (let k = 0; k < 6; k++) {
    all = Math.max(0.5, Math.hypot(to.x - from.x, to.y - from.y) / speed(s))
    to = place(i, s.time + all)
  }
  return { from, to, all, pad }
}
/** Sends sheep to planet i. All of them get there. */
export function leapTo(s: Space, i: number, free = false, born = false) {
  if (s.size || s.body[i] >= 1 || !canLand(s, i) || (!free && s.leaps < 1)) return false
  const way = cargo(s, i)
  if (!way || way.n <= 0) return false
  if (!free) s.leaps--
  const { many } = way
  if (!born) s.body[way.pad] -= way.n / BODIES[way.pad].area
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
  if (s.size === 2) { if (!jumpFar(s, from, i)) return false } else { s.jumps.push({ from, to: i, left: JUMP_SECONDS, n: 0 }); if (s.size === 1 && has(s, 'long')) for (const j of passed(s, from, i)) s.known[j] = true, s.jumps.push({ from, to: j, left: JUMP_SECONDS, n: 0 }) }
  s.leaps--
  return true
}
/** Stars right under a leap. */
export function passed(s: Space, from: number, to: number) {
  const { at } = web(s), [ax, ay] = at[from], [bx, by] = at[to], long = Math.hypot(bx - ax, by - ay) || 1
  return at.map((_, i) => i).filter((i) => {
    if (i === from || i === to || s.star[i] > 0 || lost(s, i) || s.jumps.some((j) => j.to === i)) return false
    const k = ((at[i][0] - ax) * (bx - ax) + (at[i][1] - ay) * (by - ay)) / long
    return k > 0 && k < long && Math.abs((at[i][0] - ax) * (by - ay) - (at[i][1] - ay) * (bx - ax)) / long < 0.06
  })
}
export function nearestFull(s: Space, i: number) {
  const { at } = web(s)
  return nearest(s.star.length, reach(s) * (s.size === 2 ? 1 : 3), (j) => (j !== i && (s.star[j] >= 1 || (s.size === 2 && s.roles[j] && s.star[j] > STAY + 0.05)) ? Math.hypot(at[j][0] - at[i][0], at[j][1] - at[i][1]) : Infinity))
}

function tick(s: Space, dt: number) {
  s.time += dt
  s.wool += woolRate(s) * dt
  s.leaps = Math.min(maxLeaps(s), s.leaps + dt / leapEvery(s))
  if ((s.comet -= dt) < -COMET_SECONDS) s.comet = 70 + Math.random() * 40
  fly(s, dt)
  const size = s.size
  let before = flock(s), after = -1 // only those born are growth, not those who left or landed
  if (!s.size) {
    for (const shot of s.shots) if ((shot.left -= dt) <= 0) s.body[shot.to] = Math.min(1, s.body[shot.to] + shot.n / BODIES[shot.to].area)
    s.shots = s.shots.filter((v) => v.left > 0)
    before = flock(s)
    s.body = s.body.map((c, i) => breed(c, fillRate(s) * PACE[i], dt))
    after = flock(s)
    s.body.forEach((c, i) => { if (c >= 1 && i !== HOME && i !== SUN && !gave(s, i)) s.gifts.push(i) })
    if ((has(s, 'nav') || gave(s, NEPTUNE)) && (s.auto += dt * ((has(s, 'nav') ? 1 : 0) + (gave(s, NEPTUNE) ? 1 : 0))) > 2.5) {
      s.auto = 0
      const i = wanting(s)[0]
      if (i !== undefined) leapTo(s, i, true)
    }
    // Nests take turns, so with more of them somebody is always leaving.
    if (has(s, 'nest') && (s.brood = (s.brood ?? 0) + dt * s.body.filter((c, i) => c >= 0.9 && i !== SUN).length) > 5) {
      s.brood = 0
      const i = wanting(s)[0]
      if (i !== undefined) leapTo(s, i, true, true)
    }
    // Planets that were covered once count, even if some have just left.
    if (s.body[SUN] >= 1 && s.body.every((_, i) => i === HOME || i === SUN || gave(s, i))) grow(s, 1)
  } else if (s.size === 2) {
    for (const j of s.jumps) if ((j.left -= dt) <= 0) s.star[j.to] = Math.min(1, s.star[j.to] + j.n / NEAR[j.to].area)
    s.jumps = s.jumps.filter((j) => j.left > 0)
    before = flock(s)
    for (let i = 0; i < NEAR.length; i++) if (s.star[i] > 0) {
      s.star[i] = breed(s.star[i], galaxyFill(s, i), dt)
      // Along the threads they come on foot, a few at a time.
      if (s.star[i] < 1 && has(s, 'yarn')) s.star[i] = Math.min(1, s.star[i] + 0.0035 * dt)
    }
    after = flock(s)
    for (let i = 0; i < NEAR.length; i++) if (s.star[i] > 0) {
      if (s.star[i] >= 1 && !s.roles[i]) {
        s.roles[i] = s.last
        if (has(s, 'swarm')) NEAR.map((_, j) => j).filter((j) => s.known[j] && !s.roles[j] && s.star[j] < 0.7).sort((a, b) => Math.hypot(NEAR[a].x - NEAR[i].x, NEAR[a].y - NEAR[i].y) - Math.hypot(NEAR[b].x - NEAR[i].x, NEAR[b].y - NEAR[i].y)).slice(0, 3).forEach((j) => jumpFar(s, i, j, 0.25))
      }
    }
    if (has(s, 'scouts') && (s.auto += dt) > 4) {
      s.auto = 0
      const i = s.star.map((f, i) => [f, i]).filter(([f, i]) => f < 1 && !s.roles[i] && s.known[i] && nearestFull(s, i) >= 0).sort((a, b) => a[0] - b[0])[0]?.[1]
      if (i !== undefined) jumpFar(s, nearestFull(s, i), i)
    }
    if (s.roles.every((r) => r)) grow(s, 3)
  } else {
    const { at } = web(s), full = s.star.map((f) => f >= 1), near = around(at, reach(s))
    // Out among the galaxies nobody has to be sent any more, and it only gets quicker.
    const eager = s.size === 3 ? (0.000025 + s.auto * 0.0000002) : (has(s, 'quick') ? 0.0022 : 0) * (has(s, 'crowd') ? 4 : 1)
    s.auto += dt
    // Everybody makes for the last few, so that the end does not hang on one of them.
    const rush = Math.max(1, 30 / Math.max(1, bare(s)))
    for (let i = 0; i < at.length; i++) {
      if (s.star[i] >= 1) continue
      if (s.star[i] > 0) { s.star[i] = Math.min(1, s.star[i] + dt / (s.size === 1 ? 15 : 8)); if (s.star[i] >= 1 && giant(s, i)) burst(s, i); continue }
      if (lost(s, i) || !s.known[i]) continue
      const close = near[i].filter((j) => full[j])
      // With a run-up some of them make it across the dark between the arms.
      if (!close.length && (has(s, 'quick') || s.size === 3) && Math.random() < 0.004 * rush * dt && !s.jumps.some((j) => j.to === i)) { const from = nearestFull(s, i); if (from >= 0) s.jumps.push({ from, to: i, left: JUMP_SECONDS, n: 0 }) }
      if (close.length && Math.random() < eager * rush * close.length * dt && !s.jumps.some((j) => j.to === i))
        s.jumps.push({ from: close[Math.floor(Math.random() * close.length)], to: i, left: JUMP_SECONDS, n: 0 })
    }
    const down = s.jumps.filter((j) => (j.left -= dt) <= 0)
    s.jumps = s.jumps.filter((j) => j.left > 0)
    for (const j of down) {
      s.star[j.to] = Math.max(s.star[j.to], 0.01)
      if (s.size === 1 && has(s, 'far')) reveal(s, ...at[j.to], 0.1)
      if (!has(s, 'hush')) continue
      const gap = (i: number) => Math.hypot(at[i][0] - at[j.to][0], at[i][1] - at[j.to][1])
      const next = at.map((_, i) => i).filter((i) => s.star[i] === 0 && s.known[i] && gap(i) < reach(s) && !s.jumps.some((o) => o.to === i)).sort((a, b) => gap(a) - gap(b))[0]
      if (next !== undefined) s.jumps.push({ from: j.to, to: next, left: JUMP_SECONDS, n: 0 })
    }
    if (s.size === 1 && s.star.every((f) => f >= 1)) grow(s, 2)
  }
  if (size === s.size) s.growth += (((after < 0 ? flock(s) : after) - before) / dt - s.growth) * Math.min(1, dt)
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
  offers: (s): Offer<Space>[] => [...probeTile(s), ...upgradeOffers(s, UPGRADES.filter((u) => s.size === Math.floor(u.at / 100)), progress(s), (s, id) => { if (id === 'sling') s.leaps = maxLeaps(s) })],
  ...NO_CHEESE,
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
  lambs: (s) => s.growth, earns: woolRate,
  progress: (s) => (s.size + (s.size ? count(s) / s.star.length : s.body.slice(0, SUN).reduce((a, b, i) => a + (gave(s, i) ? 1 : b), 0) / SUN)) / 4,
  done: (s) => s.size === 3 && s.star.every((f) => f >= 1),
  about(s, stat) {
    if (stat === 'wool') return ['Wool', [['The solar system brings in', 'The galaxy brings in', 'The galaxies bring in', 'The universe brings in'][s.size], per(woolRate(s))]]
    return ['Sheep', ['Spreading', per(s.growth)], s.size ? [s.size === 1 ? 'Stars wrapped' : 'Galaxies wrapped', `${count(s)}/${s.star.length}`] : ['Planets covered', `${s.body.slice(0, SUN).filter((c, i) => c >= 1 || i === HOME || gave(s, i)).length}/${SUN}`]]
  },
  also: (id) => (id === 'scouts' ? ['Share of a galaxy per leap', (s) => SHARE_FAR * 100 * (has(s, 'scouts') ? 3 : 1), (n) => `${dec(n)}%`] : null),
  gauge(id) {
    if (id === 'thick') return ['Sheep double every', (s) => Math.LN2 / fillRate(s), secs]
    if (id === 'sling') return ['Wait between leaps', (s) => leapEvery(s), secs]
    if (id === 'nav') return ['A free leap every', (s) => (has(s, 'nav') ? 2.5 / (gave(s, NEPTUNE) ? 2 : 1) : 0), secs, 'new']
    if (id === 'far' || id === 'long') return ['Reach', (s) => (reach(s) / web(s).reach) * 100, share]
    if (id === 'probe') return ['Still in the dark', (s) => unknown(s), fmt]
    if (id === 'seekers') return ['A probe sees', (s) => (probeSees(s) / PROBE[s.size].sees) * 100, share]
    if (id === 'wings') return ['Sheep double every', (s) => Math.LN2 / galaxyFill(s, 0), secs]
    if (id === 'three') return ['Sheep per leap', (s) => (has(s, 'three') ? 4 : 1), fmt]
    if (id === 'loom3' || id === 'yarn') return ['Wool', (s) => woolRate(s), per]
    if (id === 'shades' || id === 'plug') return ['Room', (s) => room(s), fmt]
    return null
  },
}
