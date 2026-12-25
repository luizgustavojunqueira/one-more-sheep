// What the flock asks for between one round and the next. Each pact holds for good, in every act. No DOM.
import { credit, fmt, pact, rules, type Act, type Base } from './act.ts'

export interface Pact { id: string; name: string; gives: string; takes: string }
/** Three to choose from after each round. */
export const PACTS: Pact[][] = [
  [
    { id: 'mouth', name: 'The one that eats', gives: 'Everything costs half the wool and half the cheese.', takes: 'With each purchase it eats a few of the flock.' },
    { id: 'heads', name: 'The one with two heads', gives: 'Where you had to choose one of two, take both.', takes: 'Those cost twice the sheep.' },
    { id: 'hands', name: 'The one with hands', gives: 'Whatever takes a click, it does for you.', takes: 'It keeps a fifth of the wool.' },
  ],
  [
    { id: 'calm', name: 'The one that waits', gives: 'Wool pays 2% more for each second you buy nothing, up to triple.', takes: 'A purchase starts it over.' },
    { id: 'debt', name: 'The one that lends', gives: 'Spend wool you do not have yet, up to a minute of it.', takes: 'While you owe, wool pays a quarter less.' },
    { id: 'blind', name: 'The one with no face', gives: 'Time runs twice as fast while you click nothing.', takes: 'Each click slows it down for five seconds.' },
  ],
  [
    { id: 'candle', name: 'The one with the candle', gives: 'You can put them to sleep twice as often.', takes: 'They wake up more easily.' },
    { id: 'hole', name: 'The hollow one', gives: 'Those who fall asleep never wake up.', takes: 'Each one takes fewer along.' },
    { id: 'legs', name: 'The one with too many legs', gives: 'Each time, two more places fall asleep too.', takes: 'You can put them to sleep less often.' },
  ],
]
export const ROUNDS = PACTS.length + 1

/** How many times more the wool pays for having waited. */
export const patience = (s: Base) => (pact('calm') ? 1 + Math.min(2, (s.calm ?? 0) * 0.02) : 1)
/** How fast time runs for someone who last clicked so many seconds ago. */
export const drowse = (since: number) => (pact('blind') ? (since > 5 ? 2 : 0.8) : 1)
const EATS = 0.04

/** An act as it is played under the pacts made so far. With none it is the act itself. */
export function bend<S extends Base>(act: Act<S>): Act<S> {
  return {
    ...act,
    offers(s) {
      const list = act.offers(s)
      if (!pact('mouth')) return list
      return list.map((o) => (o.id === 'probe' || o.id === 'sheep' || !(o.wool || o.cheese) ? o : {
        ...o, wool: Math.ceil(o.wool / 2), cheese: o.cheese / 2,
        buy(s) {
          o.buy(s)
          const n = Math.floor(Math.min(act.spare(s), act.sheep(s) * EATS))
          if (n >= 1) act.paySheep(s, n)
        },
      }))
    },
    tick(s, dt) {
      const before = s.wool, out = act.tick(s, dt), got = s.wool - before
      if (!rules.pacts.length) return out
      const k = (pact('hands') ? 0.8 : 1) * patience(s) * (before < 0 ? 0.75 : 1)
      if (got > 0) s.wool += got * (k - 1)
      s.flow = (s.flow ?? 0) + ((Math.max(0, got) * k) / dt - (s.flow ?? 0)) * Math.min(1, dt / 3)
      s.calm = (s.calm ?? 0) + dt
      return out
    },
    about(s, stat, income) {
      const rows = act.about(s, stat, income)
      if (stat !== 'wool') return rows
      if (pact('calm')) rows.push(['For waiting', `×${patience(s).toFixed(1)}`])
      if (pact('debt')) rows.push(['You can owe', fmt(credit(s))])
      return rows
    },
  }
}
