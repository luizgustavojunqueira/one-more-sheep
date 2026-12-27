// Times the acts on the way down for good, careless and absent players, and without each upgrade. usage: node sim/down.ts house|body|cell|slits [runs]
import { playBody, playCell, playHouse, playSlits, taste, type Style } from './bots.ts'
const [, , name, runs = '6'] = process.argv
const [play, ids, sides] = ({
  house: [playHouse, ['legs', 'bags', 'extra', 'scouts'], ['haul', 'sweep']], body: [playBody, ['pump', 'pulse', 'valves'], ['both', 'strong']],
  cell: [playCell, ['feed', 'early', 'self'], ['three', 'fat']], slits: [playSlits, ['flock', 'gap', 'sleepwalk'], ['throng', 'focus']],
} as Record<string, [(s: Style, l: () => void) => [boolean, { time: number }], string[], string[]]>)[name]
const go = (label: string, style: Style, fork: 0 | 1) => {
  taste.fork = fork
  const all = Array.from({ length: Number(runs) }, () => play(style, () => {})), m = all.map(([, s]) => s.time / 60)
  console.log(label.padEnd(20), (m.reduce((a, b) => a + b, 0) / m.length).toFixed(1).padStart(6), 'min ', m.slice(0, 6).map((v) => v.toFixed(0)).join(' '), all.every(([ok]) => ok) ? '' : 'STUCK')
}
for (const fork of [0, 1] as const) {
  console.log(`-- ${name}, choosing ${sides[fork]}`)
  go('looks every 4 s', { every: 4 }, fork); go('looks every 15 s', { every: 15 }, fork); go('looks every 40 s', { every: 40 }, fork)
  go('at random', { every: 6, how: 'random' }, fork); go('worst order', { every: 4, how: 'far' }, fork); go('never touches it', { how: 'never' }, fork)
  for (const id of [...ids, sides[fork]]) go(`no ${id}`, { every: 4, without: [id] }, fork)
}
