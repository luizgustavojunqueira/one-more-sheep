// A bot for each act. `active` runs from 0 (barely looks) to 1 (never stops).
import { affordable, buy, type Act, type Base } from '../src/act.ts'
import { bend } from '../src/pacts.ts'
import { hush, newUndo, undo, waking, type Undo } from '../src/undo.ts'
import { farm, newFarm, shear, fetch, handRate, type Farm } from '../src/farm.ts'
import { CAPS, build, country, newCountry, sell, type Country, type Work } from '../src/country.ts'
import { canStorm, choosing, fare, forward, newPlanet, planet, price, push, ready, storm, target, type Planet } from '../src/planet.ts'
import { ROLES, nearestFull, lost, catchComet, jumpTo, leapTo, newSpace, space, wanting, type Space } from '../src/space.ts'
import { dream, merge, shy, newDream, pairs, type Dream } from '../src/dream.ts'
import { PARTS, aim, body, filled, newBody, shoo as chase, turn, type Body } from '../src/body.ts'
import { cell, cut, newCell, split, type Cell } from '../src/cell.ts'
import { HOME, house, lay, most, newHouse, route, type Crumb, type House } from '../src/house.ts'
import { newSlits, search, shoo, slits, type Slits } from '../src/slits.ts'

export type Log = (time: number, what: string, sheep: number) => void

/** Which side of each fork to take, or 2 to buy whatever comes up at random. */
export const taste = { fork: 0 as 0 | 1 | 2 }
const SECOND = ['dairy', 'hut', 'coop', 'tracks', 'nest', 'crowd', 'swarm', 'giants', 'sweep', 'focus', 'strong', 'fat']

export function play<S extends Base>(act: Act<S>, s: S, log: Log, turn: (dt: number) => void, skip: (id: string, wool: number) => boolean, limit = 3 * 3600) {
  act = bend(act)
  const dt = 0.1
  let steps = 0
  while (!act.done(s) && s.time < limit) {
    act.tick(s, dt)
    turn(dt)
    if (++steps % 5) continue
    let list = act.offers(s)
    if (taste.fork === 2) { if (Math.random() < 0.9) continue; list = list.sort(() => Math.random() - 0.5) }
    for (const o of list) {
      if (!affordable(act, s, o) || (taste.fork < 2 && (skip(o.id, o.wool) || (o.id === 'market' && act.sheep(s) < act.room(s) * 0.85) || (o.not && SECOND.includes(o.id) !== (taste.fork === 1))))) continue
      buy(act, s, o.id)
      if (o.id !== 'sheep' && o.id !== 'market' && o.id !== 'probe') log(s.time, o.name, act.sheep(s))
      break
    }
  }
  return act.done(s)
}

export function playFarm(day: number, active: number, log: Log): [boolean, Farm] {
  const s = newFarm(day)
  let hand = 0, at = 0
  const ok = play(farm, s, log, (dt) => {
    // Someone who keeps the shears moving gets most of the cuts they could.
    hand = Math.min(2, hand + active * handRate(s) * dt)
    for (let k = 0; hand >= 1 && k < s.coats.length; k++) { at = (at + 1) % s.coats.length; if (shear(s, at, true)) hand-- }
    if (s.stray < -5 && Math.random() < active * dt * 0.3) fetch(s)
  }, (id, wool) => {
    // Do not blow the field money on something that costs nearly as much.
    const field = farm.offers(s).find((o) => o.id === 'field')
    return !['field', 'milk', 'cellar'].includes(id) && !!field && wool > field.wool * 0.6
  })
  return [ok, s]
}

export function playCountry(day: number, wool: number, active: number, log: Log): [boolean, Country] {
  const s = newCountry(day, wool)
  // One path leans on wool and the other on lambs. Both keep some cheese coming.
  const plan: Work[] = taste.fork === 1 ? ['mill', 'barn', 'barn', 'creamery'] : ['mill', 'mill', 'barn', 'creamery']
  let wait = 0
  const ok = play(country, s, log, (dt) => {
    if (s.cart < -4 && Math.random() < active * dt * 0.25) sell(s)
    if ((wait += dt * active) < 4) return
    wait = 0
    const i = CAPS.findIndex((_, i) => s.owned[i] && !s.works[i].includes(plan[i % 4]))
    if (i >= 0) build(s, i, plan[i % 4])
  }, (id, wool) => {
    const land = country.offers(s).filter((o) => o.place)
    return !id.startsWith('county') && land.length > 0 && wool > Math.min(...land.map((o) => o.wool)) * 1.2
  })
  return [ok, s]
}

/** The order in which they go for the continents. */
const ORDER = [5, 1, 3, 4, 2]
export function playPlanet(day: number, wool: number, active: number, log: Log): [boolean, Planet] {
  const s = newPlanet(day, wool)
  let wait = 0, seen = 0
  const ok = play(planet, s, log, (dt) => {
    if (s.won.length > seen) { seen = s.won.length; log(s.time, `--- won ${s.won[seen - 1]}`, planet.sheep(s)) }
    if ((wait += dt * active) < 1) return
    wait = 0
    if (s.pushes >= 1) push(s, forward(s))
    // Someone who waits a little for the flock to come back.
    const city = target(s).find((i) => canStorm(s, i))
    if (city !== undefined && ready(s, city) > price(s, city) * 1.15) storm(s, city)
    const c = ORDER.find((c) => !s.opened.includes(c))
    if (c !== undefined && taste.fork < 2 && choosing(s) && planet.spare(s) > fare(s) * 1.1) buy(planet, s, `cont${c}`)
  }, (id) => id.startsWith('cont'))
  return [ok, s]
}

export function playSpace(day: number, wool: number, active: number, log: Log): [boolean, Space] {
  const s = newSpace(day, wool)
  let wait = 0, size = 0
  const ok = play(space, s, log, (dt) => {
    if ((wait += dt * active) < 1) return
    wait = 0
    if (s.comet < -3 && Math.random() < 0.25) catchComet(s)
    if (s.size !== size) { size = s.size; log(s.time, `--- size ${size}`, space.sheep(s)) }
    if (s.size === 2) s.roles.forEach((r, i) => { if (r) s.roles[i] = ROLES[i % ROLES.length] })
    if (s.leaps < 1) return
    if (!s.size) {
      const want = wanting(s)
      if (!want.length) return
      leapTo(s, want[0])
    } else for (let t = 0; t < 40; t++) if (jumpTo(s, Math.floor(Math.random() * s.star.length))) break
  }, (id) => {
    // A probe is worth it when there is little left to colonise.
    if (id !== 'probe' || s.probes.length > 1) return id === 'probe'
    if (!s.size) return wanting(s).length > 2 || s.probes.length > 0
    return s.star.filter((f, i) => f === 0 && s.known[i] && !lost(s, i) && nearestFull(s, i) >= 0).length > 4
  })
  return [ok, s]
}

export function playDream(day: number, active: number, log: Log): [boolean, Dream] {
  const s = newDream(day)
  let wait = 0
  const ok = play(dream, s, log, (dt) => {
    if ((wait += dt * active) < 1) return
    wait = 0
    const two = pairs(s)[0]
    const black = s.flock.find((e) => e.kind === 'black'), big = s.flock.filter((e) => e !== black && e.level <= shy(s)).sort((a, b) => b.level - a.level)[0]
    if (two) merge(s, ...two)
    else if (black && big) merge(s, black, big)
  }, () => false)
  return [ok, s]
}

export function playUndo(active: number, log: Log): [boolean, Undo] {
  const s = newUndo(5)
  let at = -1
  const ok = play(undo, s, log, (dt) => {
    if (s.layer !== at) log(s.time, `--- map ${at = s.layer}`, undo.sheep(s))
    if (Math.random() < active * dt * 2) hush(s, waking(s))
  }, () => false)
  return [ok, s]
}

/** How someone plays the acts on the way down: how often they look, and whether they choose well. `without` is never bought. */
export interface Style { every?: number; how?: 'well' | 'far' | 'random' | 'never'; without?: string[] }
/** Plays one of them. `look` is what the player does each time they look. */
function down<S extends Base>(act: Act<S>, s: S, log: Log, { every = 2, how = 'well', without = [] }: Style, look: (how: string) => void): [boolean, S] {
  let wait = 0
  return [play(act, s, log, (dt) => {
    if (how === 'never' || (wait -= dt) > 0) return
    wait = every
    look(how)
  }, (id) => without.includes(id)), s]
}
export function playHouse(style: Style, log: Log): [boolean, House] {
  const s = newHouse(2), far = (c: { x: number; y: number }) => Math.hypot(c.x - HOME.x, c.y - HOME.y)
  return down(house, s, log, style, (how) => {
    if (s.trails.length >= most(s)) return
    const free = s.crumbs.filter((c) => !s.trails.some((t) => t.crumb === c.id))
    const worth = (c: Crumb) => (c.big && s.upgrades.includes('haul') ? 3 : 1) / far(c)
    const c = how === 'well' ? free.sort((a, b) => worth(b) - worth(a))[0] : how === 'far' ? free.sort((a, b) => far(b) - far(a))[0] : free[Math.floor(Math.random() * free.length)], w = c && route(c)
    if (w) lay(s, w)
  })
}
export function playSlits(style: Style, log: Log): [boolean, Slits] {
  const s = newSlits(2)
  return down(slits, s, log, { every: 3, ...style }, (how) => {
    shoo(s)
    const at = how === 'well' ? search(s, 40) : s.gaps.map(() => Math.random() * 1.6 - 0.8)
    if (at) { s.gaps = at; s.seek = 8; s.aim = null }
  })
}
export function playBody(style: Style, log: Log): [boolean, Body] {
  const s = newBody(2)
  // The parts that help the most come first.
  const order = ['lungs', 'left', 'right', 'ear', 'stomach', 'brain', 'liver', 'hand'].map((id) => PARTS.findIndex((p) => p.id === id))
  if (style.how === 'far') order.reverse()
  const goal = (list: number[]) => { const i = list.find((i) => !filled(s, i)); if (i !== undefined) aim(s, i) }
  return down(body, s, log, style, (how) => {
    if (s.dog) chase(s)
    if (how === 'random') turn(s, Math.floor(Math.random() * 7))
    else if (s.upgrades.includes('both')) { goal(order.filter((i) => i < 4)); goal(order.filter((i) => i > 3)) } else goal(order)
  })
}
export function playCell(style: Style, log: Log): [boolean, Cell] {
  const s = newCell(2)
  return down(cell, s, log, style, (how) => {
    if (how === 'random') { const p = s.pens[Math.floor(Math.random() * s.pens.length)]; cut(s, p.id, Math.random() * 3.14, Math.random() - 0.5); return }
    // One stroke goes through a few at a time.
    for (let k = 0; k < 3; k++) split(s)
  })
}
