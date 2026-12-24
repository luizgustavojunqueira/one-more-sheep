// What every act of the game has in common. No DOM, so the simulator can use it.

import { digits, locale, t } from './i18n.ts'

export interface Base {
  day: number; time: number; wool: number; upgrades: string[]
  flow?: number // wool a second, evened out
  calm?: number // seconds since anything was bought
}

/** What holds in the round being played: which one it is, and the pacts made on the way there. */
export const rules = { round: 1, pacts: [] as string[] }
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
  done(s: S): boolean
  /** How much of the act is behind them, from 0 to 1. */
  progress(s: S): number
  /** Rows for the tooltips of the counters. */
  about(s: S, stat: 'wool' | 'sheep' | 'cheese', income: { crew: number; hand: number }): Row[]
  /** The number an offer changes, read before and after buying it. */
  /** A figure that buying something moves: its name, how to read it and how to write it. Some mean nothing until they are bought. */
  gauge(id: string): Gauge<S> | null
  /** The second figure, for what does two things at once. */
  also?(id: string): Gauge<S> | null
}

export const has = (s: Base, id: string) => s.upgrades.includes(id)
export const affordable = <S extends Base>(act: Act<S>, s: S, o: Offer<S>) =>
  !o.full && !o.wait && s.wool + credit(s) >= o.wool && (!o.sheep || act.spare(s) >= o.sheep) && act.cheese(s) >= o.cheese * (1 - 1e-9)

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
/** One-time purchases, shown once `reached` gets to their `at`. */
export const upgradeOffers = <S extends Base>(s: S, list: Upgrade[], reached: number): Offer<S>[] =>
  list.filter((u) => !has(s, u.id) && !(u.not && has(s, u.not) && !pact('heads')) && reached >= u.at && (!u.needs || has(s, u.needs)))
    .map((u) => ({ id: u.id, name: u.name, effect: u.effect, wool: u.wool, cheese: 0, sheep: u.sheep && u.not && pact('heads') ? u.sheep * 2 : u.sheep, ...(u.not && !pact('heads') && { not: list.find((v) => v.id === u.not)?.name, rival: u.not }), buy: (s) => { s.upgrades.push(u.id) } }))

export function fmt(n: number): string {
  if (n <= -1) return `−${fmt(-n)}`
  n = Math.floor(n * (1 + 1e-12) + 1e-9)
  if (n < 1e6) return digits(n.toLocaleString('en'))
  if (locale.digits === 'short') for (const [size, unit] of UNITS)
    if (n >= size && n < size * 1000) { const v = n / size; return digits(v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : String(Math.floor(v))) + (locale.lang === 'pt' && unit === 'B' ? 'bi' : locale.lang === 'pt' && unit === 'T' ? 'tri' : locale.lang === 'pt' && unit === 'Q' ? 'qua' : unit) }
  const e = Math.floor(Math.log10(n) + 1e-9)
  return digits((n / 10 ** e).toFixed(2)) + `e${e}`
}
const UNITS = [[1e15, 'Q'], [1e12, 'T'], [1e9, 'B'], [1e6, 'M']] as const
/** For the counters, where a phone has little room. */
export const brief = (n: number) => (n >= 1e5 && n < 1e6 && innerWidth < 900 && locale.digits === 'short' ? `${Math.floor(n / 1000)}k` : fmt(n))
/** A plain decimal, such as a number of seconds. */
export const dec = (n: number, places = 1) => digits(n.toFixed(places))
/** For text that carries a number and must be put together after translation. */
export const fill = (text: string, values: Record<string, string>) => t(text, values)
export const secs = (n: number) => `${n < 100 ? dec(n) : fmt(Math.round(n))}s`
export const share = (n: number) => `${Math.round(n)}%`
/** What was gained or lost between two readings. */
export const gap = (from: number, to: number, show: (n: number) => string) => `${to < from ? '−' : '+'}${show(Math.abs(to - from))}`
export const per = (n: number) => `${n < 0.005 ? '0' : n < 1 ? dec(n, 2) : n < 100 ? dec(n) : fmt(n)}/s`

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
