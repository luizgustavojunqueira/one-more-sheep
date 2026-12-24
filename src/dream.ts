// The last act. Every sheep is a universe. Two of the same size make a bigger one, until the ground gives way.
import { fmt, has, per, upgradeOffers, type Act, type Base, type Offer, type Upgrade, secs } from './act.ts'

export interface Ewe { id: number; level: number; x: number; y: number; tx: number; ty: number; wait: number; held?: boolean; kind?: 'black' | 'ram' }
export interface Dream extends Base {
  flock: Ewe[]
  next: number // id for the next lamb
  due: number // seconds until it comes
  sooner: number
  deeper: number
  fence: number
  pairing: number
  broken: number // seconds since the ground gave way
  endless: boolean // stayed at the fence, so nothing breaks any more
}
/** A sheep of this level is more than the field can carry. */
export const TOO_MUCH = 19
export const FALL_SECONDS = 7

const FORK: Upgrade[] = [
  { id: 'twins', name: 'Twins', effect: 'Lambs come two at a time', wool: 0, sheep: 4, at: 5, not: 'giants' },
  { id: 'giants', name: 'Heavy lambs', effect: 'One lamb in ten is three sizes bigger', wool: 0, sheep: 4, at: 5, not: 'twins' },
]

export const newDream = (day: number, _wool = 0): Dream => ({
  day, time: 0, wool: 0, upgrades: [], next: 2, due: 3, sooner: 0, deeper: 0, fence: 0, pairing: 0, broken: 0, endless: false,
  flock: [{ id: 1, level: 0, x: 0.5, y: 0.6, tx: 0.5, ty: 0.6, wait: 2 }],
})

export const room = (s: Dream) => 10 + s.fence * 4
export const birthEvery = (s: Dream) => 4.5 * 0.82 ** s.sooner
export const worth = (s: Dream, level: number) => 3 ** level * (has(s, 'starlight') ? 3 : 1)
const woolRate = (s: Dream) => (s.broken ? 0 : s.flock.reduce((t, e) => t + worth(s, e.level), 0))
export const heaviest = (s: Dream) => s.flock.reduce((t, e) => Math.max(t, e.level), 0)

/** Equals go together, and the black one goes with anyone. */
export const matches = (s: Dream, a: Ewe, b: Ewe) => a !== b && (a.level === b.level || (a.kind === 'black' && (b.kind === 'black' || b.level <= shy(s))) || (b.kind === 'black' && a.level <= shy(s)))
/** The largest sheep the black one dares to go near. */
export const shy = (s: Dream) => s.deeper + 4
/** The black sheep takes on the size of whoever it meets. */
const sizeOf = (a: Ewe, b: Ewe) => (a.kind === b.kind ? Math.max(a.level, b.level) : a.kind === 'black' ? b.level : a.level)
export function merge(s: Dream, a: Ewe, b: Ewe) {
  if (!matches(s, a, b) || s.broken || !s.flock.includes(a) || !s.flock.includes(b)) return false
  s.flock.splice(s.flock.indexOf(a), 1)
  const ram = a.kind === 'ram' || b.kind === 'ram'
  b.level = sizeOf(a, b) + 1
  delete b.kind
  b.wait = 1; b.tx = b.x; b.ty = b.y
  // A ram knocks every pair in the field together.
  if (ram) for (const [c, d] of pairs(s)) merge(s, c, d)
  return true
}
/** Every two sheep that could be put together now, smallest first. */
export function pairs(s: Dream): [Ewe, Ewe][] {
  const seen = new Map<number, Ewe>(), found: [Ewe, Ewe][] = []
  for (const e of [...s.flock].sort((a, b) => a.level - b.level)) {
    if (e.held || e.kind === 'black') continue
    const other = seen.get(e.level)
    if (other) { found.push([other, e]); seen.delete(e.level) } else seen.set(e.level, e)
  }
  return found
}

function tick(s: Dream, dt: number) {
  s.time += dt
  if (s.broken) { s.broken += dt; return }
  s.wool += woolRate(s) * dt
  if (s.flock.length < room(s) && (s.due -= dt) <= 0) {
    s.due = Math.max(0.05, s.due + birthEvery(s))
    for (let k = has(s, 'twins') && s.flock.length + 1 < room(s) ? 2 : 1; k > 0; k--) {
      const x = 0.12 + Math.random() * 0.76, y = 0.2 + Math.random() * 0.7
      const level = s.deeper + (has(s, 'giants') && Math.random() < 0.1 ? 3 : 0)
      const top = heaviest(s), luck = Math.random(), few = s.flock.filter((e) => e.kind === 'black').length < 2
      const kind = top >= 3 && luck < 0.05 && few ? 'black' as const : top >= 5 && luck > 0.94 ? 'ram' as const : undefined
      s.flock.push({ id: s.next++, level, x, y, tx: x, ty: y, wait: 1 + Math.random() * 3, ...(kind && { kind }) })
    }
  }
  for (const e of s.flock) {
    if (e.held) continue
    const dx = e.tx - e.x, dy = e.ty - e.y, d = Math.hypot(dx, dy)
    if (d > 0.005) { const v = Math.min(d, 0.05 * dt); e.x += (dx / d) * v; e.y += (dy / d) * v }
    else if ((e.wait -= dt) < 0) { e.wait = 2 + Math.random() * 5; e.tx = Math.max(0.08, Math.min(0.92, e.x + (Math.random() - 0.5) * 0.3)); e.ty = Math.max(0.18, Math.min(0.94, e.y + (Math.random() - 0.5) * 0.3)) }
  }
  if (has(s, 'drift')) {
    for (const [a, b] of pairs(s)) {
      const d = Math.hypot(a.x - b.x, a.y - b.y)
      if (d < 0.03) merge(s, a, b)
      else { const v = Math.min(d, 0.04 * dt); a.x += ((b.x - a.x) / d) * v; a.y += ((b.y - a.y) / d) * v; a.tx = b.x; a.ty = b.y; b.tx = b.x; b.ty = b.y }
    }
  }
  if (!s.endless && heaviest(s) >= TOO_MUCH) s.broken = 0.001
}

function offers(s: Dream): Offer<Dream>[] {
  if (s.broken) return []
  const list: Offer<Dream>[] = [], top = heaviest(s)
  if (s.sooner < 9) list.push({ id: 'sooner', name: 'Count faster', effect: 'Lambs come sooner', wool: Math.round(25 * 6.5 ** s.sooner), cheese: 0, buy: (s) => { s.sooner++; s.due = Math.min(s.due, birthEvery(s)) } })
  if (top >= 2 && (s.deeper < 10 || s.endless)) list.push({
    id: 'deeper', name: 'Deeper sleep', effect: 'Lambs are born one size bigger', wool: Math.round(300 * 11 ** Math.min(6, s.deeper) * (s.endless ? 13 : 3) ** Math.max(0, s.deeper - 6)), cheese: 0,
    // Smaller ones grow to match, or they would never find a partner again.
    buy: (s) => { s.deeper++; for (const e of s.flock) e.level = Math.max(e.level, s.deeper) },
  })
  if (top >= 3 && s.fence < 3) list.push({ id: 'fence', name: 'Push the fence', effect: 'Room for four more', wool: Math.round(900 * 40 ** s.fence), cheese: 0, buy: (s) => { s.fence++ } })
  if (top >= 4 && !has(s, 'starlight')) list.push({ id: 'starlight', name: 'Starlight', effect: 'Fleece is worth three times as much', wool: 9000, cheese: 0, buy: (s) => { s.upgrades.push('starlight') } })
  if (top >= 6 && !has(s, 'drift')) list.push({ id: 'drift', name: 'Familiar faces', effect: 'Equal sheep find each other', wool: 60000, cheese: 0, buy: (s) => { s.upgrades.push('drift') } })
  list.push(...upgradeOffers(s, FORK, top))
  return list
}

export const dream: Act<Dream> = {
  tick, offers, room,
  cheese: () => 0, payCheese: () => {}, cheeseRate: () => null,
  spare: (s) => s.flock.length - 1,
  // The smallest ones go.
  paySheep(s, n) { s.flock.sort((a, b) => b.level - a.level).splice(s.flock.length - n) },
  sheep: (s) => s.flock.length,
  lambs: (s) => (s.flock.length < room(s) && !s.broken ? 1 / birthEvery(s) : 0),
  progress: (s) => Math.min(1, (heaviest(s) / TOO_MUCH) ** 2),
  done: (s) => s.broken >= FALL_SECONDS,
  about(s, stat) {
    if (stat === 'wool') return ['Wool', ['The dream brings in', per(woolRate(s))]]
    return ['Sheep', ['Lambs', per(dream.lambs(s))], ['Universes', fmt(s.flock.reduce((t, e) => t + 2 ** e.level, 0))], ['In the heaviest', fmt(2 ** heaviest(s))], ...(s.flock.length >= room(s) ? [pairs(s).length || s.flock.some((e) => e.kind === 'black' && s.flock.some((o) => matches(s, e, o))) ? 'No room. Put two together.' : 'No room. Buy something.'] : [])]
  },
  gauge(id) {
    if (id === 'sooner') return ['Wait between lambs', (s) => birthEvery(s), secs]
    if (id === 'deeper') return ['Universes in a lamb', (s) => 2 ** s.deeper, fmt]
    if (id === 'fence') return ['Room', (s) => room(s), fmt]
    if (id === 'starlight') return ['Wool', (s) => woolRate(s), per]
    return null
  },
}
