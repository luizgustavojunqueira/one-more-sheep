// Every English line written in the sources, checked against the Portuguese dictionary.
import { readFileSync, readdirSync } from 'node:fs'
import { PT } from '../src/pt.ts'
const src = new URL('../src/', import.meta.url)
const lines = new Set<string>()
for (const f of readdirSync(src).filter((f) => f.endsWith('.ts') && f !== 'pt.ts')) {
  const text = readFileSync(new URL(f, src), 'utf8').replace(/^\s*\/\/.*$/gm, '')
  for (const m of text.matchAll(/'((?:[^'\\\n]|\\.)*)'|"([^"\n]*)"/g)) { const s = (m[1] ?? m[2]).replace(/\\'/g, "'"); if (!['Click', 'Tap', 'Clique', 'Toque', 'Clicar', 'Tocar', 'Escape'].includes(s) && /^[A-Z{][a-z} ].*[a-z.}]$/.test(s)) lines.add(s) }
}
const lost = [...lines].filter((s) => !(s in PT))
console.log(lost.length ? `Not translated:\n${lost.join('\n')}` : `All ${lines.size} lines translated.`)
