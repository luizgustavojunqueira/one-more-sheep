// What every act of the game has in common. No DOM, so the simulator can use it.

import { digits, locale, t } from './i18n.ts'

export interface Base {
  day: number; time: number; wool: number; upgrades: string[]
  flow?: number // wool a second, evened out
  calm?: number // seconds since anything was bought
}

/** What holds in the round being played: which one it is, and the pacts made on the way there. */
export const rules = { round: 1, pacts: [] as string[], paths: [] as ('up' | 'down')[] }
export const pact = (id: string) => rules.pacts.includes(id)
/** Wool that may be spent before it is there. */
export const credit = (s: Base) => (pact('debt') ? 60 * Math.max(0, s.flow ?? 0) : 0)

export interface Offer<S> {
  id: string; name: string; effect: string
  wool: number; cheese: number
  sheep?: number // paid out of the flock
  pay?: (s: S) => void // how, when it matters which ones go
  not?: string // name of the choice this one rules out
  rival?: string // and its id
  wait?: number // seconds until it can be done again
  /** On sale out on the map instead of in the shop. */
  place?: boolean
  mark?: string // small icon on the sign
  have?: number // how many there are already
  full?: boolean
  until?: number // how far along, from 0 to 1, what has to happen first is
  why?: string // and what that is
  line?: string // said once it is bought
  buy: (s: S) => void
}

export type Row = string | [string, string]

export type Gauge<S> = [string, (s: S) => number, (n: number) => string, 'new'?]

export interface Act<S extends Base> {
  tick(s: S, dt: number): number[] | void
  offers(s: S): Offer<S>[]
  cheese(s: S): number
  payCheese(s: S, n: number): void
  /** Sheep that can be given away. Never so many that the flock cannot recover. */
  spare(s: S): number
  paySheep(s: S, n: number): void
  cheeseRate(s: S): number | null // null while there is no cheese to speak of
  sheep(s: S): number
  room(s: S): number
  lambs(s: S): number
  /** Wool a second, where it can be told without playing on. */
  earns?(s: S): number
  /** What is earned and spent, when it is not wool: its icon, and the lines that name it. */
  coin?: { icon: string; more?: string; away?: string }
  done(s: S): boolean
  /** How much of the act is behind them, from 0 to 1. */
  progress(s: S): number
  /** Rows for the tooltips of the counters. */
  about(s: S, stat: 'wool' | 'sheep' | 'cheese', income: { crew: number; hand: number }): Row[]
  /** A figure that buying something moves: its name, how to read it and how to write it. Some mean nothing until they are bought. */
  gauge(id: string): Gauge<S> | null
  /** The second figure, for what does two things at once. */
  also?(id: string): Gauge<S> | null
}

/** For the acts without any cheese. */
export const NO_CHEESE = { cheese: () => 0, payCheese: () => {}, cheeseRate: () => null }

export const has = (s: Base, id: string) => s.upgrades.includes(id)
/** What costs no wool can be had even by someone who owes some. */
export const affordable = <S extends Base>(act: Act<S>, s: S, o: Offer<S>) =>
  !o.full && !o.wait && o.until === undefined && (!o.wool || s.wool + credit(s) >= o.wool) && (!o.sheep || act.spare(s) >= o.sheep) && act.cheese(s) >= o.cheese * (1 - 1e-9)

export function buy<S extends Base>(act: Act<S>, s: S, id: string): Offer<S> | null {
  const o = act.offers(s).find((o) => o.id === id)
  if (!o || !affordable(act, s, o)) return null
  s.wool -= o.wool
  if (o.cheese) act.payCheese(s, o.cheese)
  if (o.pay) o.pay(s); else if (o.sheep) act.paySheep(s, o.sheep)
  o.buy(s)
  s.calm = 0
  return o
}

export interface Upgrade { id: string; name: string; effect: string; wool: number; at: number; needs?: string; sheep?: number; not?: string }
/** One-time purchases, shown once `reached` gets to their `at`. `then` is what else happens when one is bought. */
export const upgradeOffers = <S extends Base>(s: S, list: Upgrade[], reached: number, then?: (s: S, id: string) => void): Offer<S>[] =>
  list.filter((u) => !has(s, u.id) && !(u.not && has(s, u.not) && !pact('heads')) && reached >= u.at && (!u.needs || has(s, u.needs)))
    .map((u) => ({ id: u.id, name: u.name, effect: u.effect, wool: u.wool, cheese: 0, sheep: u.sheep && u.not && pact('heads') ? u.sheep * 2 : u.sheep, ...(u.not && !pact('heads') && { not: list.find((v) => v.id === u.not)?.name, rival: u.not }), buy: (s) => { s.upgrades.push(u.id); then?.(s, u.id) } }))
/** Something that can be bought `max` times, counted under its own name in the state. */
export const level = <K extends string, S extends Base & Record<K, number>>(s: S, id: K, max: number, o: { name: string; effect: string; wool: number }): Offer<S>[] =>
  s[id] < max ? [{ id, ...o, cheese: 0, have: s[id], buy: (s) => { (s as Record<K, number>)[id]++ } }] : []
/** The sign that ends a size on the way down. `until` is how close it is, or null once it can be done. */
export const halving = <S extends Base>(name: string, effect: string, until: number | null, why: string, buy: (s: S) => void): Offer<S> =>
  ({ id: 'halve', place: true, mark: 'half', name, effect, wool: 0, cheese: 0, ...(until !== null && { until, why }), buy })

export function fmt(n: number, steady = false): string {
  if (n <= -1) return `−${fmt(-n, steady)}`
  n = Math.floor(n * (1 + 1e-12) + 1e-9)
  const short = locale.digits === 'short'
  if (n < (short ? SHORT_FROM : 1e6)) return digits(n.toLocaleString('en'))
  const unit = short && UNITS.find(([size]) => n >= size && n < size * 1000)
  if (!unit) { const e = Math.floor(Math.log10(n) + 1e-9); return digits((n / 10 ** e).toFixed(2)) + `e${e}` }
  const [size, en, pt] = unit, v = n / size, places = v < 10 ? 2 : v < 100 ? 1 : 0, text = (Math.floor(v * 10 ** places + 1e-6) / 10 ** places).toFixed(places)
  return digits(steady ? text : text.replace(/\.0+$/, '')) + (locale.lang === 'pt' ? pt : en)
}
/** Every number in the game is written by `fmt`. From here on it is cut short: size, English, Portuguese. */
const SHORT_FROM = 1e4
const UNITS = [[1e15, 'Q', 'qua'], [1e12, 'T', 'tri'], [1e9, 'B', 'bi'], [1e6, 'M', 'M'], [1e3, 'k', 'k']] as const
export const dec = (n: number, places = 1) => digits(n.toFixed(places))
/** For text that carries a number and must be put together after translation. */
export const fill = (text: string, values: Record<string, string>) => t(text, values)
export const secs = (n: number) => `${n < 100 ? dec(n) : fmt(Math.round(n))}s`
export const share = (n: number) => `${Math.round(n)}%`
/** What was gained or lost between two readings. */
export const gap = (from: number, to: number, show: (n: number) => string) => `${to < from ? '−' : '+'}${show(Math.abs(to - from))}`
export const per = (n: number) => `${n < 0.005 ? '0' : n < 1 ? dec(n, 2) : n < 100 ? dec(n) : fmt(n)}/s`

/** Which of `n` things is the closest, as long as one is closer than `reach`. Otherwise -1. */
export function nearest(n: number, reach: number, far: (i: number) => number) {
  let best = -1
  for (let i = 0; i < n; i++) { const d = far(i); if (d < reach) { reach = d; best = i } }
  return best
}

export function hash(x: number, y: number) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
/** Smooth noise, 0 to 1. */
export function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), f = (t: number) => t * t * (3 - 2 * t)
  const u = f(x - i), v = f(y - j)
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1)
  return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v
}
