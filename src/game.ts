// Which act comes when. On the way up each day goes one act further than the last.
import { rules, type Act, type Base } from './act.ts'
import { country, newCountry, type Country } from './country.ts'
import { dream, newDream, type Dream } from './dream.ts'
import { farm, newFarm, type Farm } from './farm.ts'
import { body, newBody, type Body } from './body.ts'
import { cell, newCell, type Cell } from './cell.ts'
import { house, newHouse, type House } from './house.ts'
import { newSlits, slits, type Slits } from './slits.ts'
import { newPlanet, planet, type Planet } from './planet.ts'
import { bend } from './pacts.ts'
import { newSpace, space, type Space } from './space.ts'
import { newUndo, undo, type Undo } from './undo.ts'

/** The state each act plays with. */
export interface States { farm: Farm; country: Country; planet: Planet; space: Space; dream: Dream; house: House; body: Body; cell: Cell; slits: Slits; undo: Undo }
export type Stage = keyof States
export type Path = 'up' | 'down'
export interface Game {
  day: number; stage: Stage; s: Base
  /** 1 on the first path, 2 on the other, 3 from halfway along it, and 4 on the last night. A pact is made between each and the next. */
  round: number; pacts: string[]
  /** The paths taken so far, the first one first. */
  paths: Path[]
  /** Seconds played before this act. */
  played?: number
  ending?: 'falling' | 'jump' | 'stay'
}
/** The state of an act, if that is the one being played. */
export const on = <K extends Stage>(g: Game, stage: K) => (g.stage === stage ? (g.s as States[K]) : null)
/** What the player has done over every game. It survives starting over. */
export interface Life {
  marks: string[]; shorn: number; strays: number; dogs?: boolean; comets: number; deals: number; taken: string[]
  black: boolean; early: boolean; jumped: boolean; stayed: boolean; slept: boolean; counted: boolean; made: string[]
}
export const newLife = (): Life => ({ marks: [], shorn: 0, strays: 0, comets: 0, deals: 0, taken: [], black: false, early: false, jumped: false, stayed: false, slept: false, counted: false, made: [] })

export const ACTS: Record<Stage, Act<any>> = { farm: bend(farm), country: bend(country), planet: bend(planet), space: bend(space), dream: bend(dream), house: bend(house), body: bend(body), cell: bend(cell), slits: bend(slits), undo: bend(undo) }
const CREATE: Record<Stage, (day: number, wool: number) => Base> = { farm: (day) => newFarm(day), country: newCountry, planet: newPlanet, space: newSpace, dream: newDream, house: newHouse, body: newBody, cell: newCell, slits: newSlits, undo: newUndo }

/** Two paths leave the first fence: over it everything grows for four more days, and under it everything shrinks in one long night. */
const PATHS: Record<Path, Stage[][]> = { up: [['farm'], ['farm', 'country'], ['farm', 'country', 'planet'], ['planet', 'space'], ['dream']], down: [['farm'], ['house', 'body', 'cell', 'slits']] }
/** The button that ends an act when the day goes on. */
export const LEAVE: Partial<Record<Stage, string>> = { farm: 'Open the gate', country: 'Set sail', planet: 'Leap', space: 'Close your eyes', house: 'Go in by the ear', body: 'Go into a cell', cell: 'Go through the smallest gap' }

/** The path being walked, which is the last one taken. */
export const path = (g: Game): Path => g.paths[g.paths.length - 1] ?? 'up'
export const other = (p: Path): Path => (p === 'up' ? 'down' : 'up')
/** What everybody agreed to and where they have been, for all the rules to see. */
export const settle = (g: Game) => { rules.round = g.round; rules.pacts = g.pacts; rules.paths = g.paths; return g }
export function enter(day: number, stage: Stage, wool = 0, round = 1, pacts: string[] = [], paths: Path[] = day > 1 ? ['up'] : []): Game {
  Object.assign(rules, { round, pacts, paths }) // the last night is laid out by them
  return settle({ day, stage, round, pacts, paths, s: CREATE[stage](day, Math.max(0, wool)) })
}
/** The first act of a day on the path being walked. */
export const wakeUp = (day: number, g?: Game): Game => (g ? enter(day, PATHS[path(g)][day - 1][0], 0, g.round, g.pacts, g.paths) : enter(1, 'farm'))
/** The night in which everything that was covered is put to sleep. */
export const lastly = (g: Game): Game => enter(5, 'undo', 0, 4, g.pacts, g.paths)
/** The next act of the same day. */
export const onward = (g: Game, next: Stage): Game => enter(g.day, next, g.s.wool, g.round, g.pacts, g.paths)
/** The act after this one today, or null when it is time for bed. */
export function following(g: Game): Stage | null {
  if (g.stage === 'undo') return null
  const today = PATHS[path(g)][g.day - 1] ?? []
  return today[today.indexOf(g.stage) + 1] ?? null
}
/** Halfway along the second path one more of them joins. */
export const midway = (g: Game) => g.round === 2 && (path(g) === 'up' ? g.day === 3 && g.stage === 'planet' : g.stage === 'body')
