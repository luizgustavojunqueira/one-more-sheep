// Buys at random, badly, many times over. Nobody should ever be left with no way forward.
import { playCountry, playDream, playFarm, playPlanet, playSpace, taste } from './bots.ts'

taste.fork = 2
const quiet = () => {}, games = Number(process.argv[2] ?? 12)
const runs: [string, () => [boolean, { time: number }]][] = [
  ...[1, 2, 3].map((d) => [`farm ${d}`, () => playFarm(d, 0.15, quiet)] as [string, () => [boolean, { time: number }]]),
  ...[2, 3].map((d) => [`country ${d}`, () => playCountry(d, 0, 0.15, quiet)] as [string, () => [boolean, { time: number }]]),
  ...[3, 4].map((d) => [`planet ${d}`, () => playPlanet(d, 0, 0.15, quiet)] as [string, () => [boolean, { time: number }]]),
  ['space', () => playSpace(4, 0, 0.15, quiet)], ['dream', () => playDream(5, 0.15, quiet)],
]
const only = process.argv[3]
for (const [name, run] of runs.filter(([n]) => !only || n === only)) {
  const all = Array.from({ length: name.startsWith('planet') || name === 'space' ? Math.ceil(games / 4) : games }, run)
  const minutes = all.map(([, s]) => s.time / 60)
  console.log(name.padEnd(10), `stuck ${all.filter(([ok]) => !ok).length} of ${all.length}`, ` ${Math.min(...minutes).toFixed(0)} to ${Math.max(...minutes).toFixed(0)} min`)
}
