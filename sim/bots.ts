// A bot for each act. `active` runs from 0 (barely looks) to 1 (never stops).
import { affordable, buy, type Act, type Base } from '../src/act.ts'
import { bend } from '../src/pacts.ts'
import { hush, newUndo, undo, waking, type Undo } from '../src/undo.ts'
import { farm, count, newFarm, shear, fetch, handRate, type Farm } from '../src/farm.ts'
import { CAPS, build, country, newCountry, sell, type Country, type Work } from '../src/country.ts'

import { canStorm, choosing, fare, forward, newPlanet, planet, price, push, ready, storm, target, type Planet } from '../src/planet.ts'

import { ROLES, nearestFull, lost, catchComet, jumpTo, leapTo, newSpace, space, wanting, type Space } from '../src/space.ts'

import { dream, merge, shy, newDream, pairs, type Dream } from '../src/dream.ts'

export type Log = (time: number, what: string, sheep: number) => void

/** Which side of each fork to take, or 2 to buy whatever comes up at random. */
export const taste = { fork: 0 as 0 | 1 | 2 }
const SECOND = ['dairy', 'hut', 'coop', 'tracks', 'nest', 'crowd', 'swarm', 'giants']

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
    for (let k = 0; hand >= 1 && k < count(s); k++) { at = (at + 1) % count(s); if (shear(s, at, true)) hand-- }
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

export const order = { of: [5, 1, 3, 4, 2] as number[] }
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
    const c = order.of.find((c) => !s.opened.includes(c))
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
