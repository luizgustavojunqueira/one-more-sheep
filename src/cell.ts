// The third act on the way down: pens with a soft fence, and one black sheep in each. A full pen has two. Cut it between them and
// it is two pens, each of which fills up again. A half without a black sheep only waits. No DOM.
import { fmt, halving, has, level, NO_CHEESE, per, secs, upgradeOffers, type Act, type Base, type Offer, type Upgrade } from './act.ts'

export const LAST = 3
/** Pens that fit at each size, and sheep in one pen of the first. */
export const FIT = [12, 16, 20, 24], EACH = 4e6
export interface Pen { id: number; x: number; y: number; g: number; axis: number; pale: number }
export interface Cell extends Base {
  pens: Pen[]; ids: number; deep: number; feed: number
  wide: number // the field's width against its height, as the window has it
  self: number // seconds until one splits on its own
}
export const newCell = (day: number): Cell => ({ day, time: 0, wool: 0, upgrades: [], pens: [{ id: 1, x: 0.5, y: 0.5, g: 0.5, axis: 0.4, pale: 0 }], ids: 2, deep: 0, feed: 0, wide: 1, self: 0 })

export const fit = (s: Pick<Cell, 'deep'>) => FIT[s.deep]
/** Sheep in one full pen: as many as the whole field held one size up. */
export const each = (s: Pick<Cell, 'deep'>) => FIT.slice(0, s.deep).reduce((a, b) => a * b, EACH)
const room = (s: Pick<Cell, 'deep'>) => fit(s) * each(s)
/** What fits at the smallest size. */
export const TOTAL = room({ deep: LAST })
/** Seconds from a fresh half to a full pen. */
export const fillsIn = (s: Cell) => 26 * 2.9 ** s.deep * 0.8 ** s.feed
/** How full it has to be for the second black sheep to turn up. */
export const ripeAt = (s: Cell) => (has(s, 'early') ? 0.65 : 1)
export const ripe = (s: Cell, p: Pen) => !p.pale && p.g >= ripeAt(s) - 1e-6
export const crowded = (s: Cell) => s.pens.length >= fit(s)
/** Where the black sheep stand, measured from the middle, with the fence at 1. */
export const blacks = (s: Cell, p: Pen): [number, number][] => (p.pale ? [] : ripe(s, p) ? [[Math.cos(p.axis) * 0.42, Math.sin(p.axis) * 0.42], [-Math.cos(p.axis) * 0.42, -Math.sin(p.axis) * 0.42]] : [[0, 0]])
const PALE = 45

/** Cuts a pen along a line: `angle` is the way it runs and `off` how far from the middle it passes, from -1 to 1. */
export function cut(s: Cell, id: number, angle: number, off = 0): 'good' | 'bad' | null {
  const p = s.pens.find((p) => p.id === id)
  if (!p || crowded(s) || Math.abs(off) > 0.75 || p.g < 0.2) return null
  const nx = -Math.sin(angle), ny = Math.cos(angle), side = blacks(s, p).map(([x, y]) => x * nx + y * ny > off), good = side.length === 2 && side[0] !== side[1]
  const part = Math.max(0.15, Math.min(0.85, 0.5 - off * 0.6)), has_ = side[0] ?? true, three = good && has(s, 'three') && s.pens.length + 1 < fit(s), extra = has(s, 'fat') && good ? 0.18 : 0
  const child = (k: number, sign: number, pale: boolean): Pen => ({ id: s.ids++, x: p.x + nx * 0.03 * sign, y: p.y + ny * 0.03 * sign, g: Math.min(0.95 * ripeAt(s), p.g * k + extra), axis: Math.random() * Math.PI, pale: pale ? PALE : 0 })
  const both = [child(part, 1, !good && !has_), child(1 - part, -1, !good && has_)]
  if (three) both.push({ ...child(0.3, 0, false) })
  s.pens.splice(s.pens.indexOf(p), 1, ...both)
  return good ? 'good' : 'bad'
}
/** Cuts one pen as it should be cut. */
export function split(s: Cell) { const p = s.pens.find((p) => ripe(s, p)); return p ? cut(s, p.id, p.axis + Math.PI / 2) : null }

function tick(s: Cell, dt: number) {
  s.time += dt
  const grow = (0.5 * dt) / fillsIn(s)
  for (const p of s.pens) if (p.pale) p.pale = Math.max(0, p.pale - dt); else { p.g = Math.min(1, p.g + grow); p.axis += dt * 0.12 }
  s.wool += rate(s) * dt
  // Pens push each other apart, and drift back to the middle.
  const r = 0.46 / Math.sqrt(fit(s)), kx = Math.sqrt(s.wide), ky = 1 / kx
  for (let i = 0; i < s.pens.length; i++) {
    const a = s.pens[i]
    for (let j = i + 1; j < s.pens.length; j++) {
      const b = s.pens[j], dx = (a.x - b.x) * kx || 1e-3, dy = (a.y - b.y) * ky, d = Math.hypot(dx, dy), least = r * (Math.sqrt(a.g) + Math.sqrt(b.g)) * 1.04
      if (d < least) { const k = (Math.min(1, dt * 14) * (least - d)) / d / 2; a.x += (dx * k) / kx; a.y += (dy * k) / ky; b.x -= (dx * k) / kx; b.y -= (dy * k) / ky }
    }
    const m = r * Math.sqrt(a.g), mx = m / kx, my = m / ky
    a.x += (0.5 - a.x) * dt * 0.05; a.y += (0.5 - a.y) * dt * 0.05
    a.x = Math.max(mx, Math.min(1 - mx, a.x)); a.y = Math.max(my, Math.min(1 - my, a.y))
  }
  if (has(s, 'self') && !crowded(s) && (s.self -= dt) < 0) { s.self = 3; split(s) }
}
const total = (s: Cell) => s.pens.reduce((t, p) => t + p.g, 0)
export const rate = (s: Cell) => total(s) * 3.4 ** s.deep
export const full = (s: Cell) => crowded(s) && s.pens.every((p) => p.g >= 1 - 1e-6)

export const UPGRADES: Upgrade[] = [
  { id: 'early', name: 'Early black sheep', effect: 'The second one turns up in a pen that is 65% full', wool: 260, at: 0 },
  { id: 'three', name: 'Triplets', effect: 'A good cut makes three pens, the third one small', wool: 900, at: 1, not: 'fat' },
  { id: 'fat', name: 'Good grass', effect: 'After a good cut both halves start out larger', wool: 900, at: 1, not: 'three' },
  { id: 'self', name: 'They know how', effect: 'Every three seconds a full pen splits by itself', wool: 1500, at: 1 },
]
function offers(s: Cell): Offer<Cell>[] {
  const list: Offer<Cell>[] = [], many = s.pens.filter((p) => p.g >= 1 - 1e-6).length
  if (s.deep < LAST) list.push(halving('Go into one of them', 'Inside a sheep there is another pen, with room for even more', full(s) ? null : many / fit(s), 'The field has to be full of full pens first', (s) => { s.deep++; s.pens = [{ id: s.ids++, x: 0.5, y: 0.5, g: 1, axis: 0.4, pale: 0 }] }))
  list.push(...level(s, 'feed', 18, { name: 'Fresh grass', effect: 'Pens fill up faster', wool: Math.round(45 * 2.1 ** s.feed) }))
  list.push(...upgradeOffers(s, UPGRADES, s.deep))
  return list
}
const sheep = (s: Cell) => Math.floor(total(s) * each(s))
export const cell: Act<Cell> = {
  tick, offers, sheep, earns: rate,
  room, ...NO_CHEESE,
  spare: (s) => sheep(s) * 0.5, paySheep(s, n) { const k = Math.max(0.2, 1 - n / Math.max(1, sheep(s))); for (const p of s.pens) p.g = Math.max(0.2, p.g * k) },
  lambs: (s) => (s.pens.filter((p) => !p.pale && p.g < 1).length * 0.5 * each(s)) / fillsIn(s),
  done: (s) => s.deep === LAST && full(s),
  progress: (s) => (s.deep + total(s) / fit(s)) / (LAST + 1),
  about(s, stat) {
    if (stat === 'wool') return ['Wool', ['Coming in', per(rate(s))], 'The more sheep in the pens, the more wool.']
    return ['Sheep', ['Lambs', per(cell.lambs(s))], ['Pens', `${s.pens.length}/${fit(s)}`], ['A half fills up in', secs(fillsIn(s))]]
  },
  gauge(id) {
    if (id === 'halve') return ['Room', room, fmt]
    if (id === 'feed') return ['A half fills up in', fillsIn, secs]
    return null
  },
}
