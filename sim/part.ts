// Times one act on its own. usage: node sim/part.ts space|country2|country3|planet3|planet4|dream [active] [-v]
import { playCountry, playDream, playPlanet, playSpace, type Log } from './bots.ts'
const [, , name, active = '0.6'] = process.argv, a = Number(active)
const log: Log = (t, what) => { if (process.argv.includes('-v') || what.startsWith('---')) console.log(`${(t / 60).toFixed(1).padStart(6)}  ${what}`) }
const runs: Record<string, () => [boolean, { time: number }]> = {
  country2: () => playCountry(2, 3e3, a, log), country3: () => playCountry(3, 9e3, a, log), planet3: () => playPlanet(3, 1e10, a, log),
  planet4: () => playPlanet(4, 0, a, log), space: () => playSpace(4, 4e15, a, log), dream: () => playDream(5, a, log),
}
const [ok, s] = runs[name]()
console.log(name, active, ok ? '' : 'STUCK', (s.time / 60).toFixed(1), 'min')
