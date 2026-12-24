// Which act comes when. Each day goes one act further than the last.
import { rules, type Act, type Base } from './act.ts'
import { country, newCountry } from './country.ts'
import { dream, newDream } from './dream.ts'
import { farm, newFarm } from './farm.ts'
import { newPlanet, planet } from './planet.ts'
import { bend } from './pacts.ts'
import { newSpace, space } from './space.ts'
import { newUndo, undo } from './undo.ts'

export type Stage = 'farm' | 'country' | 'planet' | 'space' | 'dream' | 'undo'
export interface Game {
  day: number; stage: Stage; s: Base
  /** From 1 to 4, with one pact made between each and the next. */
  round: number; pacts: string[]
  /** Seconds played before this act. */
  played?: number
  ending?: 'falling' | 'jump' | 'stay'
}
/** What the player has done over every game. It survives starting over. */
export interface Life {
  marks: string[]; shorn: number; strays: number; comets: number; deals: number; taken: string[]
  black: boolean; early: boolean; jumped: boolean; stayed: boolean; slept: boolean; made: string[]
}
export const newLife = (): Life => ({ marks: [], shorn: 0, strays: 0, comets: 0, deals: 0, taken: [], black: false, early: false, jumped: false, stayed: false, slept: false, made: [] })

export const ACTS: Record<Stage, Act<any>> = { farm: bend(farm), country: bend(country), planet: bend(planet), space: bend(space), dream: bend(dream), undo: bend(undo) }
const CREATE: Record<Stage, (day: number, wool: number) => Base> = { farm: (day) => newFarm(day), country: newCountry, planet: newPlanet, space: newSpace, dream: newDream, undo: newUndo }

const DAYS: Stage[][] = [['farm'], ['farm', 'country'], ['farm', 'country', 'planet'], ['planet', 'space'], ['dream']]
/** The button that ends an act when the day goes on. */
export const LEAVE: Partial<Record<Stage, string>> = { farm: 'Open the gate', country: 'Set sail', planet: 'Leap', space: 'Close your eyes' }

/** After the first round it is all one long day, each act starting as it did on this day, and time runs faster every round. */
const LONG: [Stage, number][] = [['farm', 2], ['country', 3], ['planet', 4], ['space', 4], ['dream', 5]]
const PACE: Partial<Record<Stage, number>>[] = [{}, { country: 1.2, space: 2, dream: 1.3 }, { farm: 1.4, country: 1.6, planet: 1.4, space: 3, dream: 1.7 }, {}]
export const pace = (g: Game) => PACE[g.round - 1]?.[g.stage] ?? 1

/** Which round it is, and what was agreed to, for all the rules to see. */
export const settle = (g: Game) => { rules.round = g.round; rules.pacts = g.pacts; return g }
export const enter = (day: number, stage: Stage, wool = 0, round = 1, pacts: string[] = []): Game => settle({ day, stage, round, pacts, s: CREATE[stage](day, Math.max(0, wool)) })
export const wakeIn = (round: number, pacts: string[]): Game => (round > 3 ? enter(5, 'undo', 0, round, pacts) : enter(LONG[0][1], LONG[0][0], 0, round, pacts))
/** The next act of the same day. */
export function onward(g: Game, next: Stage): Game {
  return enter(g.round > 1 ? LONG.find(([s]) => s === next)![1] : g.day, next, g.s.wool, g.round, g.pacts)
}
export const wakeUp = (day: number): Game => enter(day, DAYS[day - 1][0])
/** The act after this one today, or null when it is time for bed. */
export function following(g: Game): Stage | null {
  if (g.stage === 'undo') return null
  if (g.round > 1) return LONG[LONG.findIndex(([s]) => s === g.stage) + 1]?.[0] ?? null
  const today = DAYS[g.day - 1]
  return today[today.indexOf(g.stage) + 1] ?? null
}
