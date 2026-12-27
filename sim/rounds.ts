// Plays the second path, with the pacts it is played under, and the last night. usage: node sim/rounds.ts mouth,debt,legs [active] [--random]
import { rules } from '../src/act.ts'
import { playBody, playCell, playCountry, playDream, playFarm, playHouse, playPlanet, playSlits, playSpace, playUndo, taste } from './bots.ts'
const [list = '', active = '0.5'] = process.argv.slice(2).filter((v) => !v.startsWith('--')), a = Number(active), made = list.split(',').filter(Boolean), quiet = () => {}
if (process.argv.includes('--random')) taste.fork = 2
type Run = [string, number, (wool: number) => [boolean, { time: number; wool: number }]]
const up: Run[] = [['farm', 2, () => playFarm(2, a, quiet)], ['country', 2, (w) => playCountry(2, w, a, quiet)], ['farm', 2, () => playFarm(3, a, quiet)], ['country', 2, (w) => playCountry(3, w, a, quiet)], ['planet', 2, (w) => playPlanet(3, w, a, quiet)], ['planet', 3, () => playPlanet(4, 0, a, quiet)], ['space', 3, (w) => playSpace(4, w, a, quiet)], ['dream', 3, () => playDream(5, a, quiet)]]
const down: Run[] = [['house', 2, () => playHouse({ every: 8 }, quiet)], ['body', 2, () => playBody({ every: 8 }, quiet)], ['cell', 3, () => playCell({ every: 8 }, quiet)], ['slits', 3, () => playSlits({ every: 8 }, quiet)]]
const go = (name: string, runs: Run[]) => {
  let wool = 0, sum = 0
  const out = runs.map(([stage, round, run]) => { rules.round = round; rules.pacts = made.slice(0, round - 1); const [ok, s] = run(wool); wool = Math.max(0, s.wool); sum += s.time / 60; return `${stage} ${ok ? '' : 'STUCK '}${(s.time / 60).toFixed(1)}` })
  console.log(`${list} ${name}: ${sum.toFixed(0)} min  (${out.join(', ')})`)
}
if (!process.argv.includes('--short')) go('up', up)
go('down', down)
for (const paths of [['up', 'down'], ['down', 'up']] as ('up' | 'down')[][]) { rules.paths = paths; go(`last night after ${paths.join(' and ')}`, [['undo', 4, () => playUndo(a, quiet)]]) }
