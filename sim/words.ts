// Every English line written in the sources, checked against the Portuguese dictionary.
import { readFileSync, readdirSync } from 'node:fs'
import { PT } from '../src/pt.ts'
const src = new URL('../src/', import.meta.url)
const lines = new Set<string>()
let all = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
for (const f of readdirSync(src).filter((f) => f.endsWith('.ts') && f !== 'pt.ts')) {
  const text = readFileSync(new URL(f, src), 'utf8').replace(/^\s*\/\/.*$/gm, '')
  all += text
  for (const m of text.matchAll(/'((?:[^'\\\n]|\\.)*)'|"([^"\n]*)"/g)) { const s = (m[1] ?? m[2]).replace(/\\'/g, "'"); if (!['Click', 'Tap', 'Clique', 'Toque', 'Clicar', 'Tocar', 'Escape'].includes(s) && /^[A-Z{][a-z} ].*[a-z.}]$/.test(s)) lines.add(s) }
}
const lost = [...lines].filter((s) => !(s in PT))
console.log(lost.length ? `Not translated:\n${lost.join('\n')}` : `All ${lines.size} lines translated.`)
// And the other way round: what is in the dictionary but no longer said anywhere.
const idle = Object.keys(PT).filter((s) => ![`'${s.replace(/'/g, "\\'")}'`, `"${s}"`, `\`${s}\``, `>${s}<`].some((q) => all.includes(q)))
if (idle.length) console.log(`Never used:\n${idle.join('\n')}`)
