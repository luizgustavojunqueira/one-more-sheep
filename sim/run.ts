// Plays the whole game with bots and prints how long each act takes.
// usage: node sim/run.ts [active 0..1] [-v] [--second | --random]
import { playCountry, playFarm, playPlanet, playDream, playSpace, taste, type Log } from './bots.ts'

const active = Number(process.argv[2] ?? 0.6), verbose = process.argv.includes('-v')
if (process.argv.includes('--second')) taste.fork = 1
if (process.argv.includes('--random')) taste.fork = 2
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`
let sum = 0

function act(name: string, run: (log: Log) => [boolean, { time: number; wool: number }]) {
  let last = 0
  const gaps: [number, string][] = []
  const [ok, s] = run((time, what, sheep) => {
    if (time - last > 1) gaps.push([time - last, what])
    last = time
    if (verbose) console.log(clock(time).padStart(7), what.padEnd(20), sheep.toExponential(1))
  })
  sum += s.time
  const slow = gaps.sort((a, b) => b[0] - a[0]).slice(0, 3).map(([g, n]) => `${Math.round(g)}s ${n}`).join(', ')
  console.log(`${name.padEnd(16)} ${ok ? '' : 'STUCK '}${clock(s.time).padStart(6)}  slowest: ${slow}`)
  return s
}

act('day 1 farm', (log) => playFarm(1, active, log))
for (const day of [2, 3]) {
  const f = act(`day ${day} farm`, (log) => playFarm(day, active, log))
  const c = act(`day ${day} country`, (log) => playCountry(day, f.wool, active, log))
  if (day === 3) act('day 3 planet', (log) => playPlanet(3, c.wool, active, log))
}
const p = act('day 4 planet', (log) => playPlanet(4, 0, active, log))
act('day 4 space', (log) => playSpace(4, p.wool, active, log))
act('day 5 dream', (log) => playDream(5, active, log))
console.log('total', clock(sum))
