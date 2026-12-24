import { rules } from './act.ts'
import { t } from './i18n.ts'
import { PACTS } from './pacts.ts'
import { mood, moult, sheep } from './sprites.ts'

/** Three of them in the dark. The one that is chosen comes along. */
export function bargain(round: number): Promise<string> {
  const root = document.getElementById('pacts')!, row = root.querySelector('div')!, had = rules.pacts
  root.querySelector('p')!.textContent = t('Who wakes up with you?')
  return new Promise((done) => {
    row.replaceChildren(...PACTS[round - 1].map((p) => {
      const el = document.createElement('button'), picture = document.createElement('canvas')
      // Drawn as it will look from now on.
      mood.plain = false
      rules.pacts = [...had, p.id]; moult()
      const img = sheep(34, 3, 0, 'f', false)
      picture.width = img.width; picture.height = img.height
      picture.getContext('2d')!.drawImage(img, 0, 0)
      const say = (tag: string, text: string) => { const e = document.createElement(tag); e.textContent = t(text); return e }
      el.append(picture, say('b', p.name), say('span', p.gives), say('small', p.takes))
      el.onclick = () => { root.hidden = true; done(p.id) }
      return el
    }))
    rules.pacts = had; moult()
    root.hidden = false
  })
}
