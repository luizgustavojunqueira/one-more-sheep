// What is said to someone who seems lost.
import { affordable, type Act } from './act.ts'
import type { Life, Stage, States } from './game.ts'
import { probeCost } from './space.ts'

export interface Hint<S> {
  when: (s: S, act: Act<any>, life: Life) => boolean
  text: string
  /** Said for as long as it holds, not once every half minute. */
  now?: boolean
  /** Said even while a card is open. */
  over?: boolean
}
const full = (s: { halves?: number; deep?: number }, act: Act<any>) => !(s.halves ?? s.deep) && act.offers(s as any).some((o) => o.id === 'halve' && o.until === undefined)
const halve: Hint<any> = { when: full, text: 'It is full. The sign cuts them all in half' }

export const HINTS: { [K in Stage]?: Hint<States[K]>[] } = {
  farm: [
    { when: (s) => s.day === 1 && s.bought === 0 && s.wool === 0 && s.time > 6, text: 'Pass the shears over your sheep' },
    { when: (s, _, life) => !life.strays && s.stray < 0 && !s.upgrades.includes('dog'), text: 'A lost sheep. Click to bring it in', now: true, over: true },
  ],
  country: [
    { when: (s) => s.day === 2 && s.time > 5 && s.works.every((w) => !w.length), text: 'Click your house to choose what the county makes' },
    // Nobody can buy land without cheese, so say where it comes from.
    { when: (s, act) => { const land = act.cheeseRate(s) ? [] : act.offers(s).filter((o) => o.place); return land.length > 0 && land.every((o) => o.cheese > act.cheese(s)) }, text: 'New counties cost cheese. Click a village and make it a creamery' },
    { when: (s, _, life) => !life.deals && !s.upgrades.includes('rail') && s.cart < 0, text: 'The wool merchant is passing. Click for free wool', now: true },
  ],
  planet: [{ when: (s) => s.day === 3 && s.time > 8 && s.cover.filter((c) => c > 0).length < 9 && s.pushes >= 3, text: 'Click the grass to push the flock that way' }],
  space: [
    { when: (s) => !s.size && s.time > 6 && s.body.filter((c) => c > 0).length < 2 && !s.shots.length, text: 'Click a planet to leap there' },
    { when: (s) => s.size < 2 && !s.sent && !s.probes.length && s.wool >= probeCost(s) && (s.size > 0 || s.time > 35), text: 'There is more out there. Click the dark to send a probe' },
    { when: (s, _, life) => !life.comets && s.comet < 0, text: 'A comet. Click to catch it', now: true },
  ],
  dream: [{ when: (s) => s.time > 14 && s.flock.length > 1 && s.flock.every((e) => !e.level), text: 'Drag a sheep onto one just like it' }],
  house: [{ when: (s) => s.time > 3 && !s.trails.length && !s.wool, text: 'Drag from the hole to a crumb' }, halve],
  body: [{ when: (s) => s.time > 4 && !s.gates.some(Boolean) && s.full[0] >= 72, text: 'Click a gate in the veins to turn it' }, halve],
  cell: [
    { when: (s) => s.time > 3 && s.pens.length === 1 && s.pens[0].g >= 1, text: 'Two black sheep. Drag a line between them to cut the pen in two' },
    { when: full, text: 'The field is full. The sign leads inside one of them' },
  ],
  slits: [{ when: (s) => s.time > 5 && s.gaps.join() === '-0.22,0.22', text: 'Drag the gaps to put the light on the empty pens' }, halve],
}

/** A full field and the wool for the next one. */
export function ripe(s: any, act: Act<any>) { const next = act.offers(s).find((o) => o.id === 'field'); return !!next && act.sheep(s) >= act.room(s) && affordable(act, s, next) }
