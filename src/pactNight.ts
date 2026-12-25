import { rules } from './act.ts'
import { t } from './i18n.ts'
import { PACTS } from './pacts.ts'
import { mood, moult, sheep } from './sprites.ts'

/** Three of them in the dark. The one that is chosen comes along. */
export function bargain(round: number): Promise<string> {
  const root = document.getElementById('pacts')!, row = root.querySelector('div')!, had = rules.pacts
  root.querySelector('p')!.textContent = t('Who wakes up with you?')
  const say = (tag: string, text: string) => { const e = document.createElement(tag); e.textContent = t(text); return e }
  const portrait = (pacts: string[], wide: number) => {
    const picture = document.createElement('canvas')
    mood.plain = false
    rules.pacts = pacts; moult()
    const img = sheep(wide, 3, 0, 'f', false)
    picture.width = img.width; picture.height = img.height
    picture.getContext('2d')!.drawImage(img, 0, 0)
    return picture
  }
  // Those who came along before are still there.
  const old = root.querySelector('ul')!, with_ = PACTS.flat().filter((p) => had.includes(p.id))
  old.hidden = !with_.length
  old.replaceChildren(say('li', 'Already with you:'), ...with_.map((p) => { const li = document.createElement('li'); li.append(portrait([p.id], 34), say('b', p.name)); return li }))
  const last = root.querySelector('small')!
  last.hidden = round < PACTS.length
  last.textContent = t('Next is the last night. They all have to fall asleep.')
  return new Promise((done) => {
    row.replaceChildren(...PACTS[round - 1].map((p) => {
      const el = document.createElement('button')
      // Drawn as it will look from now on.
      el.append(portrait([...had, p.id], 34), say('b', p.name), say('span', p.gives), say('small', p.takes))
      el.onclick = () => { root.hidden = true; done(p.id) }
      return el
    }))
    rules.pacts = had; moult()
    root.hidden = false
  })
}
