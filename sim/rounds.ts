// Plays the rounds after the first, under some pacts. usage: node sim/rounds.ts mouth,debt,legs [active] [--random]
import { rules } from '../src/act.ts'
import { pace, type Stage } from '../src/game.ts'
import { playCountry, playDream, playFarm, playPlanet, playSpace, playUndo, taste } from './bots.ts'
const [, , list = '', active = '0.5'] = process.argv, a = Number(active), made = list.split(',').filter(Boolean), quiet = () => {}
if (process.argv.includes('--random')) taste.fork = 2
for (const round of [2, 3, 4]) {
  rules.round = round; rules.pacts = made.slice(0, round - 1)
  let wool = 0, sum = 0
  const acts: [Stage, () => [boolean, { time: number; wool: number }]][] = round === 4 ? [['undo', () => playUndo(a, quiet)]] : [['farm', () => playFarm(2, a, quiet)], ['country', () => playCountry(3, wool, a, quiet)], ['planet', () => playPlanet(4, wool, a, quiet)], ['space', () => playSpace(4, wool, a, quiet)], ['dream', () => playDream(5, a, quiet)]]
  const out = acts.map(([stage, run]) => { const [ok, s] = run(), min = s.time / 60 / pace({ round, stage } as any); wool = Math.max(0, s.wool); sum += min; return `${stage} ${ok ? '' : 'STUCK '}${min.toFixed(1)}` })
  console.log(`${list} round ${round}: ${sum.toFixed(0)} min  (${out.join(', ')})`)
}
