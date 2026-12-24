// The game is written in English. Everything shown goes through t(), which looks it up here.
import { PT } from './pt.ts'

export type Lang = 'en' | 'pt'
export type Digits = 'short' | 'e'
export const locale: { lang: Lang; digits: Digits } = { lang: 'en', digits: 'short' }
/** Lines asked for that have no translation. The tests expect this to stay empty. */
export const missing = new Set<string>()

// Text already translated and filled in, so passing it through twice is harmless.
const made = new Set<string>()

export function t(text: string, fill: Record<string, string> = {}): string {
  if (made.has(text)) return text
  let out = text
  if (locale.lang === 'pt' && text) {
    if (text in PT) out = PT[text]
    else if (/[a-z]{2}/i.test(text)) missing.add(text)
  }
  if (!/\{/.test(out)) return out
  out = out.replace(/\{(\w+)\}/g, (_, k) => fill[k] ?? '')
  if (made.size > 400) made.clear()
  made.add(out)
  return out
}
/** Decimal comma and thousands point where they belong. */
export const digits = (s: string) => (locale.lang === 'pt' ? s.replace(/[.,]/g, (c) => (c === '.' ? ',' : '.')) : s)
