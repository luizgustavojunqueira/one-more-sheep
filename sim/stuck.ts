// Buys at random, badly, many times over. Nobody should ever be left with no way forward.
import { rules } from '../src/act.ts'
import { PACTS } from '../src/pacts.ts'
import { playBody, playCell, playCountry, playDream, playFarm, playHouse, playPlanet, playSlits, playSpace, taste } from './bots.ts'

taste.fork = 2
const quiet = () => {}, games = Number(process.argv[2] ?? 12)
const runs: [string, () => [boolean, { time: number }]][] = [
  ...[1, 2, 3].map((d) => [`farm ${d}`, () => playFarm(d, 0.15, quiet)] as [string, () => [boolean, { time: number }]]),
  ...[2, 3].map((d) => [`country ${d}`, () => playCountry(d, 0, 0.15, quiet)] as [string, () => [boolean, { time: number }]]),
  ...[3, 4].map((d) => [`planet ${d}`, () => playPlanet(d, 0, 0.15, quiet)] as [string, () => [boolean, { time: number }]]),
  ['space', () => playSpace(4, 0, 0.15, quiet)], ['dream', () => playDream(5, 0.15, quiet)],
  ['body', () => playBody({ every: 20, how: 'random' }, quiet)], ['cell', () => playCell({ every: 20, how: 'random' }, quiet)],
  ['house', () => playHouse({ every: 20, how: 'random' }, quiet)], ['slits', () => playSlits({ every: 20, how: 'random' }, quiet)],
]
const only = process.argv[3]
for (const [name, run] of runs.filter(([n]) => !only || n === only)) {
  const all = Array.from({ length: name.startsWith('planet') || name === 'space' ? Math.ceil(games / 4) : games }, run)
  const minutes = all.map(([, s]) => s.time / 60)
  console.log(name.padEnd(10), `stuck ${all.filter(([ok]) => !ok).length} of ${all.length}`, ` ${Math.min(...minutes).toFixed(0)} to ${Math.max(...minutes).toFixed(0)} min`)
}
// The way down again, under every pair of pacts that can be brought there.
if (!only || only === 'pacts') for (const [name, run] of runs.filter(([n]) => ['house', 'body', 'cell', 'slits'].includes(n))) for (const a of PACTS[0]) for (const b of [null, ...PACTS[1]]) {
  rules.pacts = [a.id, ...(b ? [b.id] : [])]
  const all = Array.from({ length: 4 }, run), slow = Math.max(...all.map(([, s]) => s.time / 60))
  if (all.some(([ok]) => !ok) || slow > 40) console.log(name, rules.pacts.join('+'), `stuck ${all.filter(([ok]) => !ok).length} of 4, ${slow.toFixed(0)} min`)
}
