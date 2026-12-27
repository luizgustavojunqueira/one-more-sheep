// The last round. Everything has been covered, and now it is given back: hush them, and sleep spreads from one place to the next.
// The same maps as before, from the largest to the farm, until there is one sheep left.
import { fill, fmt, NO_CHEESE, pact, per, rules, secs, share, upgradeOffers, has, type Act, type Base, type Offer, type Upgrade } from './act.ts'
import { NEXT, TOTAL, CAPS } from './country.ts'
import { FULL, RING } from './planet.ts'
import { TOTAL as CELL, FIT } from './cell.ts'
import { TOTAL as BODY, PARTS } from './body.ts'
import { BEDS, TOTAL as HOUSE } from './house.ts'
import { PENS, TOTAL as SLITS } from './slits.ts'
import { BODIES, WEBS } from './space.ts'

export interface Undo extends Base {
  layer: number
  /** For each place 1 while awake and 0 once asleep. In between it is nodding off. */
  up: number[]
  hushes: number
  yawn: number; voice: number; lids: number
  worn: number // seconds on this map
  due: number // since one nodded off by itself
  left: number // sheep on the farm, at the very end
}
export type Map = 'pens' | 'cell' | 'body' | 'house' | 'cosmos' | 'stars' | 'planets' | 'planet' | 'country' | 'farm'
interface Layer { map: Map; near: number[][]; total: number; wide: number; out: number; wake: number; every: number; shy: number }
const within = (at: [number, number][], r: number) => at.map(([x, y], i) => at.map((_, j) => j).filter((j) => j !== i && Math.hypot(at[j][0] - x, at[j][1] - y) < r))
/** `wide` is how many steps a hush reaches, `out` how long one takes to nod off, `wake` how readily they wake the ones next to them, and `shy` how well sleep spreads. */
const UP: Layer[] = [
  { map: 'cosmos', near: within(WEBS[2].at, 0.17), total: 170 * WEBS[2].each, wide: 0, out: 1.1, wake: 0.05, every: 2.4, shy: 1 },
  { map: 'stars', near: within(WEBS[0].at, 0.1), total: 230 * WEBS[0].each, wide: 0, out: 1, wake: 0.07, every: 2.4, shy: 1 },
  { map: 'planets', near: BODIES.map((_, i) => [i - 1, i + 1].filter((j) => j >= 0 && j < BODIES.length)), total: WEBS[0].from, wide: 0, out: 1.6, wake: 0.8, every: 3, shy: 0.3 },
  { map: 'planet', near: RING, total: FULL, wide: 3, out: 0.5, wake: 0.24, every: 2, shy: 1 },
  { map: 'country', near: CAPS.map((_, i) => NEXT[i]), total: TOTAL, wide: 0, out: 1.5, wake: 0.75, every: 2.8, shy: 0.4 },
]
const DEEP = FIT[FIT.length - 1]
const DOWN: Layer[] = [
  { map: 'pens', near: Array.from({ length: PENS }, (_, i) => [i - 1, i + 1].filter((j) => j >= 0 && j < PENS)), total: SLITS, wide: 0, out: 1.6, wake: 0.8, every: 3, shy: 0.3 },
  { map: 'cell', near: Array.from({ length: DEEP }, (_, i) => [i - 4, i + 4, ...(i % 4 ? [i - 1] : []), ...(i % 4 < 3 ? [i + 1] : [])].filter((j) => j >= 0 && j < DEEP)), total: CELL, wide: 0, out: 1.3, wake: 0.3, every: 2.8, shy: 0.6 },
  { map: 'body', near: PARTS.map((_, i) => PARTS.map((_, j) => j).filter((j) => j !== i && (i >> 1 === j >> 1 || (i >> 2 === j >> 2 && i % 2 === j % 2)))), total: BODY, wide: 0, out: 1.5, wake: 0.6, every: 3, shy: 0.35 },
  { map: 'house', near: within(BEDS, 0.15), total: HOUSE, wide: 0, out: 1.2, wake: 0.3, every: 2.8, shy: 0.7 },
]
const FARM: Layer = { map: 'farm', near: [], total: 1000, wide: 0, out: 1, wake: 0, every: 0.9, shy: 1 }
/** The way back begins where the last path ended, and always leads to the farm. */
const layers = () => [...[...rules.paths].reverse().flatMap((p) => (p === 'up' ? UP : DOWN)), FARM]
export const last = () => layers().length - 1
export const HUSHES = 5
export const layer = (s: Undo) => layers()[s.layer]

export function newUndo(day: number): Undo {
  return { day, time: 0, wool: 0, upgrades: [], layer: 0, up: layers()[0].near.map(() => 1), hushes: HUSHES, yawn: 0, voice: 0, lids: 0, worn: 0, due: 0, left: 1000 }
}

export const hushEvery = (s: Undo) => (layer(s).every * 0.8 ** s.voice) / (pact('candle') ? 2 : 1) * (pact('legs') && s.layer < last() ? 1.9 : 1)
/** How many others one sleeper takes along, on average, with all of them awake. */
export const follow = (s: Undo) => (0.7 + 0.22 * s.yawn) * (pact('hole') ? 0.75 : 1)
/** They get tired as well, so no map can be fought over forever. */
const wake = (s: Undo) => (pact('hole') ? 0 : layer(s).wake * 0.65 ** s.lids * Math.exp(-s.worn / 100) * (pact('candle') ? 1.6 : 1))
const NOD = 2

const drop = (s: Undo, i: number) => { if (s.up[i] === 1) s.up[i] = 0.999 }
/** Everything within some steps of a place. */
function around(s: Undo, i: number, steps: number) {
  const { near } = layer(s), all = new Set([i])
  let edge = [i]
  for (let k = 0; k < steps; k++) { edge = edge.flatMap((j) => near[j]).filter((j) => !all.has(j)); for (const j of edge) all.add(j) }
  return [...all]
}
const reach = (s: Undo) => layer(s).wide + (has(s, 'cradle') ? 1 : 0)
/** Everyone in a place lies down. On the farm, a few at a time. */
export function hush(s: Undo, i: number) {
  if (s.hushes < 1) return false
  if (s.layer === last()) {
    if (s.left <= 1) return false
    s.left -= Math.max(1, Math.floor(s.left * 0.14))
  } else {
    if (s.up[i] !== 1) return false
    const spots = [i]
    if (pact('legs')) for (let k = 0; k < 2; k++) { const other = waking(s, spots); if (other >= 0) spots.push(other) }
    for (const spot of spots) for (const j of around(s, spot, reach(s))) drop(s, j)
  }
  s.hushes--
  return true
}
/** Someone who is still awake, or -1. */
export function waking(s: Undo, but: number[] = []) {
  const list: number[] = []
  s.up.forEach((u, i) => { if (u === 1 && !but.includes(i)) list.push(i) })
  return list.length ? list[Math.floor(Math.random() * list.length)] : -1
}
export const asleep = (s: Undo) => (s.layer === last() ? 1 - (s.left - 1) / 999 : s.up.reduce((t, u) => t + (u < 1 ? 1 : 0), 0) / s.up.length)

/** Every sleeper is worth the same share of its map, and later maps are worth more. */
const worth = (s: Undo) => 60 * 2.1 ** s.layer
const rate = (s: Undo) => (s.layer === last() ? 0 : asleep(s) * worth(s) * 0.05)

function tick(s: Undo, dt: number) {
  s.time += dt; s.worn += dt
  s.hushes = Math.min(HUSHES, s.hushes + dt / hushEvery(s))
  if (s.layer === last()) return
  const { near, out } = layer(s), { up } = s, chance = follow(s) * layer(s).shy, awake = wake(s), next: number[] = [], back: number[] = []
  s.wool += rate(s) * dt
  for (let i = 0; i < up.length; i++) {
    if (up[i] === 1) continue
    if (up[i] > 0) {
      up[i] -= dt / out
      if (up[i] > 0) continue
      up[i] = 0
      s.wool += worth(s) / up.length
      for (const j of near[i]) if (up[j] === 1 && Math.random() < Math.min(0.92, chance / near[i].length)) next.push(j)
      continue
    }
    if (!awake) continue
    let loud = 0
    for (const j of near[i]) if (up[j] === 1) loud++
    if (loud && Math.random() < (awake * dt * loud) / near[i].length) back.push(i)
  }
  for (const i of next) drop(s, i)
  for (const i of back) up[i] = 1
  if (has(s, 'nod') && (s.due += dt) > NOD) { s.due = 0; const i = waking(s); if (i >= 0) for (const j of around(s, i, layer(s).wide)) drop(s, j) }
  if (up.every((u) => u === 0)) {
    s.layer++
    s.up = layer(s).near.map(() => 1)
    s.hushes = HUSHES; s.worn = s.due = 0
  }
}

const FORK: Upgrade[] = [
  { id: 'nod', name: 'Nodding off', effect: 'Every two seconds some fall asleep on their own', wool: 260, at: 1, not: 'cradle' },
  { id: 'cradle', name: 'Cradle', effect: 'Sleep spreads one step further', wool: 260, at: 1, not: 'nod' },
]
function offers(s: Undo): Offer<Undo>[] {
  // Nothing is left to buy at the end.
  if (s.layer >= last()) return []
  const list: Offer<Undo>[] = []
  if (s.yawn < 8) list.push({ id: 'yawn', name: 'Yawn', effect: 'Each sleeper takes more of those around along', wool: Math.round(30 * 2.2 ** s.yawn), cheese: 0, buy: (s) => { s.yawn++ } })
  if (s.voice < 5) list.push({ id: 'hush', name: 'Soft voice', effect: 'You can put them to sleep more often', wool: Math.round(40 * 2.5 ** s.voice), cheese: 0, buy: (s) => { s.voice++ } })
  if (s.lids < 6 && !pact('hole')) list.push({ id: 'drift', name: 'Heavy eyelids', effect: 'They wake up less easily', wool: Math.round(45 * 2.4 ** s.lids), cheese: 0, buy: (s) => { s.lids++ } })
  list.push(...upgradeOffers(s, FORK, s.layer))
  return list
}

const sheep = (s: Undo) => (s.layer === last() ? s.left : (1 - asleep(s)) * layer(s).total)
export const undo: Act<Undo> = {
  tick, offers, sheep,
  coin: { icon: 'bed' },
  room: (s) => layer(s).total,
  ...NO_CHEESE,
  spare: () => 0, paySheep: () => {},
  lambs: () => 0,
  done: (s) => s.layer === last() && s.left <= 1,
  progress: (s) => (s.layer + asleep(s)) / layers().length,
  about(s, stat) {
    if (stat === 'wool') return ['Sleep', ['Those lying down bring', per(rate(s))]]
    return ['Sheep', ['Still awake', fmt(sheep(s))], ...(s.layer === last() ? [] : [fill('{n}% are asleep', { n: String(Math.floor(asleep(s) * 100)) })])]
  },
  gauge(id) {
    if (id === 'yawn') return ['Each one takes along', (s) => follow(s) * 100, share]
    if (id === 'hush') return ['Each moon is back in', (s) => hushEvery(s), secs]
    if (id === 'drift') return ['How easily they wake', (s) => 100 * 0.65 ** s.lids, share]
    return null
  },
}
