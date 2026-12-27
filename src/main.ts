import '@fontsource/jersey-15'
import './style.css'
import { affordable, buy, credit, fill, fmt, gap, pact, per, share, type Offer, type Row } from './act.ts'
import { CountryView, prepare as prepareCountry } from './countryView.ts'
import { FarmView } from './farmView.ts'
import { FORKS, MARKS } from './achievements.ts'
import { FIRST_NIGHT } from './farm.ts'
import { ACTS, LEAVE, enter, following, lastly, midway, newLife, on, onward, other, path, settle, wakeUp, type Game, type Life, type Stage } from './game.ts'
import { HINTS, ripe, type Hint } from './hints.ts'
import { locale, missing, t, type Digits, type Lang } from './i18n.ts'
import { counted, finale, lastNight } from './finale.ts'
import { bargain } from './pactNight.ts'
import { PACTS, drowse } from './pacts.ts'
import { HOMEWARD, wash, whisper } from './strange.ts'
import { PLAIN, UndoView } from './undoView.ts'
import { layer } from './undo.ts'
import { BodyView } from './bodyView.ts'
import { CellView } from './cellView.ts'
import { HouseView } from './houseView.ts'
import { SlitsView } from './slitsView.ts'
import { watched } from './slits.ts'
import { DreamView } from './dreamView.ts'
import type { Dream } from './dream.ts'
import { icon, sign } from './icons.ts'
import { mood, moult, sheep } from './sprites.ts'
import { night } from './night.ts'
import { music } from './music.ts'
import { chime, heartbeat, meet, place, snip, sound, thud } from './sound.ts'
import { PlanetView, prepare as preparePlanet } from './planetView.ts'
import { cityLine } from './planet.ts'
import { SpaceView } from './spaceView.ts'
import { calm, tint, type Card, type Spot, type View } from './view.ts'
import { copy, zoomIn, zoomOut } from './zoom.ts'

const KEY = 'one-more-sheep'
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

// Wool that really came in per second, averaged over the last few seconds.
const income = { crew: 0, hand: 0, byHand: 0 }
let asleep = false
/** While a night or the ending is showing, nothing behind it can be reached. */
function sleep(on: boolean) {
  asleep = on; music.scene = on ? 'night' : game.stage; document.querySelector('main')!.inert = on
  if (on) { pointed = null; $('tip').hidden = true }
}
let speed = 1
let away = 0 // wool earned while the page was closed

/** Loads settings, achievements and the farm. Anything damaged is set aside, not written over. */
function stored<T>(key: string, base: T): T {
  try { return { ...base, ...JSON.parse(localStorage.getItem(key) ?? '{}') } } catch { return base }
}
const config = stored(KEY + '-settings', { lang: (navigator.language.startsWith('pt') ? 'pt' : 'en') as Lang, digits: 'short' as Digits, motion: 'full', volume: 60, tune: 50, moved: false, wide: false })
const life: Life = stored(KEY + '-life', newLife())
let game: Game = read() ?? wakeUp(1)

function revive(raw: any): Game {
  const { day, stage, s, played = 0, ending, round = 1, pacts = [], paths = day > 1 ? ['up'] : [] } = raw as Game
  if (!(stage in ACTS) || !(day >= 1 && day <= 5) || typeof s?.wool !== 'number' || !(round >= 1 && round <= 4) || !Array.isArray(pacts) || !Array.isArray(paths) || paths.some((p) => p !== 'up' && p !== 'down')) throw new Error('not a save')
  const known = PACTS.flat().map((p) => p.id)
  const kept = pacts.filter((id) => known.includes(id)), g: Game = { day, stage, played, ending, round, pacts: kept, paths, s: { ...enter(day, stage, 0, round, kept, paths).s, ...s } }
  settle(g)
  ACTS[stage].offers(g.s); ACTS[stage].sheep(g.s)
  return g
}
function read(): Game | null {
  const text = localStorage.getItem(KEY)
  if (!text) return null
  try {
    const raw = JSON.parse(text), g = revive(raw.game), a = ACTS[g.stage], before = g.s.wool, had = g.s.upgrades.length
    // The sheep keep going while the page is closed, for up to an hour.
    const step = g.stage === 'planet' ? 2 : 0.5, gone = Math.min(3600, (Date.now() - raw.saved) / 1000)
    if (!g.ending || g.ending === 'stay') for (let k = 0; k < gone && !a.done(g.s) && !on(g, 'dream')?.broken; k += step) a.tick(g.s, Math.min(step, gone - k))
    if (gone > 60 && g.s.upgrades.length === had) away = g.s.wool - before
    return g
  } catch { localStorage.setItem(KEY + '-damaged', text); return null }
}
/** Another tab has gone further than this one, which must not write over it. */
let stale = false
function save() {
  if (stale) return
  localStorage.setItem(KEY, JSON.stringify({ saved: Date.now(), game }))
  localStorage.setItem(KEY + '-life', JSON.stringify(life))
}

const canvas = $<HTMLCanvasElement>('field')
/** Set while a pact does the clicking, which is quiet and earns no praise. */
let helped = false
const MAPS = {
  farm: new FarmView(canvas, (wool, sheep, at) => {
    if (!helped) snip()
    if (helped) { if (sheep >= 0) income.byHand += wool; else if (at) gain(wool, at); return }
    if (sheep === -1) { life.strays++; if (at) gain(wool, at); return }
    if (sheep === -2 && at) gain(wool, at)
    income.byHand += wool
    life.shorn++
    if (sheep === 1 && game.day > 1) life.black = true
    if (life.shorn === 1) say('Let the fleece grow back first')
  }),
  country: new CountryView(canvas, (wool, at) => { if (!helped) { thud(); chime(); life.deals++ } gain(wool, at) }),
  planet: new PlanetView(canvas, (ok, why) => { if (helped) return; if (ok) thud(); else if (why) say(why) }),
  space: new SpaceView(canvas, (ok, wool, at) => { if (ok && !helped) thud(); if (wool && at) { if (wool > 0) { life.comets++; chime() } gain(wool, at) } }),
  dream: new DreamView(canvas, meet),
  house: new HouseView(canvas, (why) => { if (!helped) say(why) }, (what) => { thud(); if (what === 'cut') chime() }),
  body: new BodyView(canvas, (line) => { if (!helped) say(line) }, (what) => { if (what === 'beat') { if (config.motion !== 'less') heartbeat() } else { if (what === 'dog' && !helped) life.dogs = true; if (!helped) thud(); if (what === 'cut' || what === 'full') chime() } }),
  cell: new CellView(canvas, (line) => { if (!helped) say(line) }, (what) => { if (what === 'cut') chime(); if (!helped) { if (what === 'good') snip(); else thud() } }),
  slits: new SlitsView(canvas, (what) => { if (what !== 'eye') thud(); if (what === 'cut') chime() }),
}
const lastView = new UndoView(canvas, MAPS, () => { if (!helped) thud() })
const VIEWS: Record<Stage, View<any>> = { ...MAPS, undo: lastView }
const act = () => ACTS[game.stage]
const view = () => VIEWS[game.stage]
const home = () => view().spot('home0')
const over = () => act().done(game.s)
const offer = (id: string) => act().offers(game.s).find((o) => o.id === id)

let lineTimer = 0
function say(text: string) {
  $('line').textContent = touch(text)
  $('line').classList.add('on')
  clearTimeout(lineTimer)
  lineTimer = window.setTimeout(() => $('line').classList.remove('on'), 7000)
}

function price(el: HTMLElement, o: Offer<any>, icons: boolean) {
  const key = `${o.full},${o.wool},${o.cheese},${o.sheep},${Math.ceil(o.wait ?? 0)},${o.until}`
  if (el.dataset.key === key) return
  el.dataset.key = key
  if (o.full) el.textContent = t('full')
  else if (o.until !== undefined) el.textContent = share(Math.floor(o.until * 100))
  else if (o.wait) el.textContent = `${Math.ceil(o.wait)}s`
  else if (!o.wool && !o.sheep && !o.cheese) el.textContent = t(o.name)
  else if (o.sheep) el.replaceChildren(icon('sheep', 1.5), fmt(o.sheep))
  else if (!icons) el.textContent = fmt(o.wool)
  else el.replaceChildren(icon('wool', 1.5), fmt(o.wool), ...(o.cheese ? [icon('cheese', 1.5), fmt(o.cheese)] : []))
}

/** Says what is missing when a sign is clicked too early, so that the click does not seem lost. */
function lacking(o: Offer<any>, el: HTMLElement) {
  const wool = o.wool - game.s.wool - credit(game.s), milk = o.cheese - act().cheese(game.s)
  if (o.why) say(o.why)
  else if (wool > 0) say(fill(act().coin?.more ?? '{n} more wool needed', { n: fmt(Math.ceil(wool)) }))
  else if (milk > 0) say(game.stage === 'farm' && !game.s.upgrades.includes('cellar') ? 'This one costs cheese. Cheese takes a Milking stool and a Cellar' : fill('{n} more cheese needed', { n: fmt(Math.ceil(milk)) }))
  else if (short(o)) say(fill('Only {n} sheep can be spent now', { n: fmt(Math.max(0, act().spare(game.s))) }))
  el.firstElementChild?.animate([{ translate: '0' }, { translate: '-5px' }, { translate: '5px' }, { translate: '0' }], { duration: 220, easing: 'steps(6)' })
}

function purchase(id: string) {
  const el = tiles.get(id), box = el?.parentElement, at = box && el ? [...box.children].indexOf(el) : 0, keys = el?.matches(':focus-visible')
  const from = (el ?? $('card')).getBoundingClientRect(), kept = structuredClone(game.s)
  const o = buy(act(), game.s, id)
  if (!o) return
  if (o.line) say(o.line)
  if (game.stage === 'cell' && id === 'halve') zoomIn(copy())
  if (FORKS.flat().includes(id) && !life.taken.includes(id)) life.taken.push(id)
  land(o, from, kept)
  paint(); save()
  // On a keyboard, carry on from the same place in the row.
  if (keys && !el!.isConnected) ((box!.children[Math.min(at, box!.children.length - 1)] ?? ($('exit').hidden ? $('hand') : $('exit'))) as HTMLElement).focus()
}

/** Wool a second over the next while, if nobody touches anything. */
function yields(s: any) {
  const quick = act().earns
  if (quick) return quick(s)
  const step = 0.5, c = structuredClone(s)
  for (let t = 0; t < 8; t += step) act().tick(c, step)
  const w = c.wool
  for (let t = 0; t < 8; t += step) act().tick(c, step)
  return (c.wool - w) / 8
}
/** The purchase flies to where it works, the change spreads out from there, and the counters jump at once. */
function land(o: Offer<any>, from: DOMRect, was: any) {
  const at = view().bought?.(o.id), still = calm()
  if (o.id !== 'sheep' && o.id !== 'market') place()
  if (o.place || o.id === 'sheep' || o.id === 'market' || o.id === 'probe') return
  const a = act(), before = yields(was), after = yields(game.s), lambs = [a.lambs(was), a.lambs(game.s)], milk = [a.cheeseRate(was) ?? 0, a.cheeseRate(game.s) ?? 0], tell = () => {
    const more = (id: string, n: number, base: number) => { if (n > base * 0.03 && per(n) !== per(0)) rise(id, n) }
    if (before > 0 && after > 0) { const k = after / before; if (k > 1.03 || k < 0.97) income.crew *= k }
    more('wool', after - before, before)
    more('sheep', lambs[1] - lambs[0], lambs[0])
    more('cheese', milk[1] - milk[0], milk[0])
  }
  if (!at || still) { tell(); return }
  const el = icon(o.id, 3), box = canvas.getBoundingClientRect(), x = box.left + at.x, y = box.top + at.y, x0 = from.left + from.width / 2, y0 = from.top + from.height / 2
  el.classList.add('flying')
  document.body.append(el)
  const to = (k: number, lift: number, size: number) => `translate(${Math.round(x0 + (x - x0) * k - el.offsetWidth / 2)}px, ${Math.round(y0 + (y - y0) * k - lift - el.offsetHeight / 2)}px) scale(${size})`
  el.animate([{ transform: to(0, 0, 1) }, { transform: to(0.5, 60, 1.6), offset: 0.5 }, { transform: to(1, 0, 1) }], { duration: 330, easing: 'ease-in-out' }).onfinish = () => { el.remove(); tell() }
}
/** What a counter has just gained a second, rising beside it. */
function rise(id: string, n: number) {
  const el = make('b', `+${rate(n)}`), stat = $(`${id}Stat`).getBoundingClientRect(), box = $('view').getBoundingClientRect()
  el.className = 'gain rise'
  $('view').append(el)
  el.style.left = `${Math.max(9, stat.left - box.left + stat.width / 2 - el.offsetWidth / 2)}px`
  el.style.top = `${Math.max(9, stat.bottom - box.top + 9)}px`
  setTimeout(() => el.remove(), 1600)
}

/** What buying this would change, in numbers. */
function change(o: Offer<any>): Row[] {
  const gauges = [act().gauge(o.id), act().also?.(o.id)].filter((g) => !!g)
  if (!gauges.length) return []
  const after = structuredClone(game.s), before = gauges.map(([, read]) => read(after))
  // What it does, not what it costs. The price has its own line.
  o.buy(after)
  return gauges.flatMap(([name, read, show, kind], i): Row[] => {
    const now = read(after)
    return now === before[i] || (!kind && show(Math.abs(now - before[i])) === show(0)) ? [] : [[name, kind ? show(now) : gap(before[i], now, show)]]
  })
}

/** The name of each act and what ends it. */
const AIMS: Record<Stage, [string, string]> = {
  farm: ['The farm', 'It ends when the last field is full'],
  country: ['The country', 'It ends when every county is full'],
  planet: ['The planet', 'It ends when sheep cover all of it, sea included'],
  space: ['Space', 'It ends when every galaxy is wrapped'],
  house: ['The house', 'It ends when they are cut in half five times and the hole is full again'],
  body: ['The body', 'It ends when they are cut in half four times and every part is full again'],
  cell: ['The cell', 'It ends when the field three pens further in is full'],
  slits: ['The smallest fence', 'It ends when they are cut in half five times and every pen is full again'],
  dream: ['The dream', 'It ends when the field can carry no more'],
  undo: ['The last night', 'It ends when one sheep is left'],
}
const done = () => share(Math.floor(Math.max(0, Math.min(1, act().progress(game.s))) * 100))
let shown = ''
function paintWay() {
  const box = $('way'), wide = $('view').clientWidth, k = Math.max(0, Math.min(1, act().progress(game.s))), x = Math.round((k * wide) / 3) * 3, key = [done(), x, wide].join()
  box.hidden = !!on(game, 'dream')?.endless || !!on(game, 'dream')?.broken
  if (key === shown) return
  shown = key
  const walker = box.querySelector('p')!
  box.querySelector('i')!.style.width = `${x}px`
  box.querySelector('b')!.textContent = done()
  walker.classList.toggle('back', k > 0.5)
  walker.style.transform = `translateX(${Math.max(0, Math.min(wide - walker.offsetWidth, k > 0.5 ? x - walker.offsetWidth : x - 39))}px)`
}

/** There may be sheep enough, but never all of them can be spent. */
const short = (o: Offer<any>) => !!o.sheep && act().spare(game.s) < o.sheep
function tipFor(id: string): Row[] {
  if (id === 'wool' || id === 'sheep' || id === 'cheese') return act().about(game.s, id, income)
  if (id === 'way') return [AIMS[game.stage][0], ['Done', done()], AIMS[game.stage][1]]
  if (id === 'gear') return !narrow() && $('menu').hidden ? ['Menu'] : []
  const o = offer(id)
  if (!o) return []
  const extra = change(o)
  return [o.name, ...(o.effect ? [o.effect] : []), ...(o.have ? [['You have', fmt(o.have)] as Row] : []), ...extra, ...(o.sheep && !o.place ? [['Costs', t('{n} sheep', { n: fmt(o.sheep) })] as Row, ...(short(o) ? [['You can spend', fmt(Math.max(0, act().spare(game.s)))] as Row, 'Part of the flock always stays behind'] : [])] : []), ...(o.not ? [['You give up', t(o.not)] as Row] : [])]
}

/** The place whose card is open. */
let chosen: string | null = null
/** The wool just won, rising from where it was won. */
function gain(wool: number, at: { x: number; y: number }) {
  const el = make('b', `${wool < 0 ? '−' : '+'}${fmt(Math.abs(wool))}`)
  el.className = wool < 0 ? 'gain spent' : 'gain'
  el.prepend(icon('wool', 2.25))
  $('view').append(el)
  el.style.left = `${Math.max(9, Math.min($('view').clientWidth - el.offsetWidth - 9, at.x - el.offsetWidth / 2))}px`
  el.style.top = `${Math.max(48, at.y - 30)}px`
  setTimeout(() => el.remove(), 1600)
}
function openCard(id: string | null, peek = false) {
  chosen = id
  $('card').classList.toggle('peek', peek)
  view().choose?.(id)
  for (const [k, el] of signs) el.classList.toggle('on', k === id)
  if (id) $('line').classList.remove('on')
  paintCard(); placeCard(); paintTip()
}
let cardKey = ''
function paintCard() {
  const box = $('card'), button = box.querySelector<HTMLButtonElement>('#buy')!
  const o = chosen && !over() ? act().offers(game.s).find((o) => o.place && o.id === chosen) : undefined
  const card: Card | null = o ? { rows: tipFor(o.id) } : chosen && !over() && view().card ? view().card!(chosen) : null
  box.hidden = !card?.rows.length
  if (!card?.rows.length) { chosen = null; view().choose?.(null); return }
  const picks = card.choices ?? [], key = JSON.stringify([card.rows, picks, o?.id])
  if (key !== cardKey) {
    cardKey = key
    box.firstElementChild!.replaceChildren(...lines(card.rows))
    const row = box.querySelector('nav')!
    // The buttons stay while their words change, so a press is never lost under the finger.
    const now = JSON.stringify([chosen, picks.map((p) => p.name)])
    if (row.dataset.key !== now) {
      row.dataset.key = now
      row.replaceChildren(...picks.map((p) => {
        const el = make('button') as HTMLButtonElement, text = make('span')
        text.append(make('b', t(p.name)), make('small'))
        el.append(icon(p.icon, 2.25), text)
        return el
      }))
    }
    picks.forEach((p, i) => {
      const el = row.children[i] as HTMLButtonElement, note = el.querySelector('small')!
      if (note.textContent !== p.note) note.textContent = p.note
      el.classList.toggle('on', p.on); el.classList.toggle('off', !!p.off)
      el.setAttribute('aria-pressed', String(p.on)); el.setAttribute('aria-disabled', String(!!p.off))
      el.onclick = () => { if (p.off) return; p.act(); thud(); paint() }
    })
  }
  box.querySelector('nav')!.hidden = !picks.length
  button.hidden = !o
  if (!o) return
  price(button, o, true)
  const can = affordable(act(), game.s, o)
  button.classList.toggle('can', can)
  button.setAttribute('aria-disabled', String(!can))
  button.onclick = () => purchase(o.id)
}
let held: { id: string; at: Spot; w: number; h: number } | null = null
/** Above its place on the map, or below if there is no room. While it is open it never shrinks, nor follows a planet along its orbit. */
function placeCard() {
  const box = $('card'), now = chosen ? view().spot(chosen) : null
  if (box.hidden || !now) { held = null; return }
  const id = `${chosen} ${box.querySelector('nav')!.hidden}`
  if (held?.id !== id) { held = { id, at: now, w: 0, h: 0 }; box.style.minWidth = box.style.minHeight = '' }
  const at = now.adrift ? held.at : now
  if (box.offsetWidth > held.w) box.style.minWidth = `${(held.w = box.offsetWidth)}px`
  if (box.offsetHeight > held.h) box.style.minHeight = `${(held.h = box.offsetHeight)}px`
  const view_ = $('view'), w = box.offsetWidth, h = box.offsetHeight, x = at.x + at.dx * 40, y = at.y + at.dy * 40
  const top = y - h - 42 >= 9 ? y - h - 42 : y + 36
  box.style.transform = `translate(${Math.round(Math.max(9, Math.min(view_.clientWidth - w - 9, x - w / 2)))}px, ${Math.round(Math.max(9, Math.min(view_.clientHeight - h - 9, top)))}px)`
}

let pointed: HTMLElement | null = null
let tipKey = ''
const lines = (rows: Row[]) => rows.map((r) => {
  const p = document.createElement('p')
  if (typeof r === 'string') p.textContent = touch(r)
  else {
    p.className = 'row'
    const value = document.createElement('b')
    value.textContent = r[1]
    p.append(t(r[0]), value)
  }
  return p
})
function paintTip() {
  // In the list everything is already said.
  const listed = listing() && !!pointed?.closest('#shop'), on = !listed && pointed?.isConnected && pointed.offsetParent ? pointed : null, map = on ? null : view().look?.()
  const tip = $('tip'), rows = on ? tipFor(on.dataset.tip!) : map?.rows ?? []
  tip.hidden = !rows.length
  if (!rows.length) { tipKey = ''; return }
  const key = JSON.stringify(rows)
  if (key !== tipKey) {
    tipKey = key
    tip.replaceChildren(...lines(rows))
  }
  const box = canvas.getBoundingClientRect()
  const at = on?.getBoundingClientRect() ?? { left: box.left + map!.x, top: box.top + map!.y, bottom: box.top + map!.y, width: 0 }
  const w = tip.offsetWidth, h = tip.offsetHeight
  const x = Math.max(9, Math.min(innerWidth - w - 9, at.left + at.width / 2 - w / 2))
  const y = at.top - h - 9 < 9 ? at.bottom + 9 : at.top - h - 9
  tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
}
/** Pointing at one of two choices strikes out the one that would be lost. */
function strike() {
  for (const el of tiles.values()) el.classList.toggle('lost', !listing() && !!el.dataset.rival && pointed?.dataset.tip === el.dataset.rival)
}
function explain(el: HTMLElement, id: string) {
  el.dataset.tip = id
  const show = () => { pointed = el; paintTip(); strike() }
  const hide = () => { if (pointed === el) { pointed = null; paintTip(); strike() } }
  el.addEventListener('pointerenter', show)
  // After a tap the tip stays until something else is tapped.
  el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hide() })
  el.addEventListener('focus', () => { if (el.matches(':focus-visible')) show() })
  el.addEventListener('blur', hide)
}

/** On a touch screen, tap rather than click. */
const touch = (text: string) => matchMedia('(pointer: coarse)').matches ? t(text).replace('Click', 'Tap').replace('click', 'tap').replace('Clicar', 'Tocar').replace('Clique', 'Toque').replace('clique', 'toque') : t(text)

let armed = ''
const byMouse = (e: MouseEvent) => (e as PointerEvent).pointerType === 'mouse'
/** With a mouse a click buys. By touch the first tap explains and the second one buys, except in the list, where everything is said. */
function pressTile(id: string, el: HTMLElement, e: MouseEvent) {
  const o = offer(id)
  if (o && (listing() ? !o.full && !o.wait && !affordable(act(), game.s, o) : short(o) && byMouse(e))) lacking(o, el)
  if ((e as PointerEvent).pointerType === 'touch' && !listing() && armed !== id) armed = id
  else purchase(id)
}
/** With a mouse the sign shows its card on hover, and a click on it buys. By touch or keyboard it opens the card. */
function pressSign(id: string, el: HTMLElement, e: MouseEvent) {
  if (byMouse(e)) {
    const o = offer(id)
    if (!o) return
    if (!affordable(act(), game.s, o)) { lacking(o, el); return }
    openCard(null); purchase(id)
    return
  }
  const keys = el.matches(':focus-visible')
  openCard(chosen === id ? null : id)
  if (keys && chosen) $('card').querySelector<HTMLElement>('button:not([hidden])')!.focus()
}

/** Keeps one button per offer inside a box, in order, without rebuilding them. */
function sync(box: HTMLElement, pool: Map<string, HTMLButtonElement>, list: Offer<any>[], build: (o: Offer<any>) => HTMLElement[]) {
  const wanted = new Set(list.map((o) => o.id))
  for (const [id, el] of pool) if (!wanted.has(id)) { el.remove(); pool.delete(id) }
  list.forEach((o, i) => {
    let el = pool.get(o.id)
    // The next field uses the same id as the last one but is another place.
    if (el && el.dataset.name !== o.name) { el.remove(); el = undefined }
    if (!el) {
      el = document.createElement('button')
      el.append(...build(o))
      el.setAttribute('aria-label', `${t(o.name)}. ${t(o.effect)}`)
      el.dataset.name = o.name
      const made = el
      if (o.place) {
        made.addEventListener('pointerenter', (e) => { if (byMouse(e)) openCard(o.id, true) })
        made.addEventListener('pointerleave', (e) => { if (byMouse(e) && $('card').classList.contains('peek')) openCard(null) })
        made.onclick = (e) => pressSign(o.id, made, e)
      } else { explain(made, o.id); made.onclick = (e) => pressTile(o.id, made, e) }
      pool.set(o.id, el)
    }
    // Two that exclude each other share a frame, with an "or" between them.
    const first = !!o.rival && list[i + 1]?.id === o.rival, second = !!o.rival && list[i - 1]?.id === o.rival
    el.classList.toggle('either', first); el.classList.toggle('other', second)
    if (second) el.dataset.or = t('or')
    if (o.rival) el.dataset.rival = o.rival
    if (o.have) el.dataset.have = fmt(o.have)
    if (box.children[i] !== el) box.insertBefore(el, box.children[i] ?? null)
    if (!o.place) price(el.querySelector('span')!, o, false)
    const can = affordable(act(), game.s, o)
    el.classList.toggle('can', can)
    el.setAttribute('aria-disabled', String(!can))
  })
}
const tiles = new Map<string, HTMLButtonElement>(), signs = new Map<string, HTMLButtonElement>()
const make = (tag: string, text = '') => { const el = document.createElement(tag); el.textContent = text; return el }

/** On a narrow screen the shop is a list behind a button, which says whether it is worth opening. On a wide one the bar sells as well, and the list explains it all. */
const narrow = () => innerWidth <= 900
const listing = () => $('shop').classList.contains('open')
let retell = 0
function openStore(on: boolean) {
  $('shop').classList.toggle('open', on)
  $('store').setAttribute('aria-expanded', String(on))
  retell = 0
  if (on) { openMenu(false); openCard(null); $('shop').scrollTop = 0; paint() }
}
function paintStore(list: Offer<any>[]) {
  const box = $('store') as HTMLButtonElement, ready = list.some((o) => affordable(act(), game.s, o)), open = listing()
  const put = (tag: string, text: string) => { const el = box.querySelector(tag)!; if (el.textContent !== text) el.textContent = text }
  put('b', t('Upgrades')); put('small', list.length ? String(list.length) : '')
  box.classList.toggle('can', ready)
  box.disabled = !list.length
  if (!open) return
  if (!tiles.size) { openStore(false); return }
  // What each one does, told a few times a second.
  if (performance.now() < retell) return
  retell = performance.now() + 400
  for (const [id, el] of tiles) {
    const rows = tipFor(id).filter((r) => typeof r === 'string' || (r[0] !== 'Costs' && r[0] !== 'You give up')), key = JSON.stringify(rows), about = el.querySelector('div')!
    if (about.dataset.key === key) continue
    about.dataset.key = key
    about.replaceChildren(...lines(rows))
  }
}

function paintOffers() {
  const all = over() ? [] : act().offers(game.s)
  const places = all.filter((o) => o.place)
  sync($('shop'), tiles, all.filter((o) => !o.place), (o) => [icon(o.id), make('div'), make('span')])
  paintStore(all.filter((o) => !o.place && !o.full))
  sync($('signs'), signs, places, (o) => [sign(`stake${o.mark ?? ''}`, game.stage !== 'farm' ? 2.25 : innerWidth < 700 ? 3 : 4)])
  $('shop').classList.toggle('more', $('shop').scrollWidth - $('shop').clientWidth - $('shop').scrollLeft > 6)
  paintCard()
}

const onPhone = () => innerWidth <= 900 && matchMedia('(pointer: coarse)').matches
function placeSigns() {
  const box = $('view'), pad = 9, roams = !!view().zoom && onPhone(), set: { el: HTMLElement; x: number; y: number; w: number; h: number }[] = []
  for (const [id, el] of signs) {
    const at = view().spot(id)
    if (!at) continue
    // On a map that is dragged about, a sign waits at its own place, even when that is out of sight.
    const away = roams && (at.x < 0 || at.y < 0 || at.x > box.clientWidth || at.y > box.clientHeight)
    el.style.visibility = away ? 'hidden' : ''
    if (away) continue
    const w = el.offsetWidth, h = el.offsetHeight
    const x = at.x - w / 2 + at.dx * (w / 2 + 12), y = at.y - h / 2 + at.dy * (h / 2 + 9)
    const clamp = (v: number, max: number) => Math.round(Math.max(pad, Math.min(max - pad, v)))
    set.push({ el, x: clamp(x, box.clientWidth - w), y: clamp(y, box.clientHeight - h), w, h })
  }
  // Nudge signs apart until none covers another.
  for (let pass = 0; pass < 12; pass++) for (const a of set) for (const b of set) {
    const dy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + 4
    if (a === b || dy <= 0 || a.x + a.w <= b.x || b.x + b.w <= a.x) continue
    const [up, down] = a.y < b.y || (a.y === b.y && a.x < b.x) ? [a, b] : [b, a]
    up.y = Math.max(pad, up.y - Math.ceil(dy / 2)); down.y = Math.min(box.clientHeight - down.h - pad, down.y + Math.ceil(dy / 2))
  }
  for (const { el, x, y } of set) el.style.transform = `translate(${x}px, ${y}px)`
  placeCard()
}

const rate = (n: number) => (n < 1e4 ? per(n) : `${fmt(n, true)}/s`)
const put = (id: string, i: number, text: string) => {
  const el = $(id).querySelectorAll('b, span, small')[i]
  if (el.textContent !== text) el.textContent = text
}
const GAP = 110
let hinted = 0, stuckAt = 0, quiet = 0, scale = 0, told = 0, left = 0, seen = false, lying = false
const free = () => !$('line').classList.contains('on')
/** Says what someone new to this place may need to hear, and what has just happened in it. */
function guide() {
  const { s } = game, a = act()
  const nudge = (text: string) => { hinted = s.time + 30; say(text) }
  for (const h of (HINTS[game.stage] ?? []) as Hint<any>[])
    if (free() && (h.over || !chosen) && (h.now || s.time > hinted) && h.when(s, a, life)) { if (h.now) say(h.text); else nudge(h.text) }
  // The field has been full for a while, but nobody has noticed the sign.
  if (game.stage !== 'farm' || !ripe(s, a)) stuckAt = s.time
  else if (s.time - stuckAt > 12 && s.time > hinted && !chosen && free()) nudge('No room left. The sign sells more land')
  if (!config.moved && view().zoom && !chosen && onPhone() && free()) {
    config.moved = true; configure()
    say('Drag to look around, and use two fingers to zoom')
  }
  const planet = on(game, 'planet'), body = on(game, 'body'), slits = on(game, 'slits'), undo = on(game, 'undo'), space = on(game, 'space')
  if (body) { const now = !!body.dog; if (now && !lying && !life.dogs) say('A white dog lay down in the vein, and nobody gets past. Click it to chase it away'); lying = now }
  if (slits) { const now = watched(slits); if (now && !seen) say('Somebody is watching, and the stripes are gone. Click the eye'); seen = now }
  if (planet) {
    const n = planet.quiet.length, line = n > quiet && cityLine(planet)
    if (line) say(line)
    quiet = n
  }
  if (undo) {
    if (undo.layer > scale) { say(HOMEWARD[layer(undo).map]); zoomIn(copy()) }
    else if (undo.left === 1 && left > 1) say('This one does not want to sleep.')
    scale = undo.layer; left = undo.left
  }
  // Something is not right with this place, and now and then it shows.
  if (game.round > 1 && s.time > told && !chosen && free()) {
    const n = Math.floor(s.time / GAP), line = whisper(game.round, game.stage, n)
    told = (n + 1) * GAP
    if (line) say(line)
  }
  if (space) {
    if (space.size > scale) {
      say(['', 'The night sky has gone out.', 'The neighbours have noticed.', 'They no longer wait to be sent.'][space.size])
      zoomOut(copy(), home)
    }
    scale = space.size
  }
}
function paint() {
  const { s } = game, a = act()
  guide()
  put('woolStat', 0, fmt(s.wool, true))
  put('woolStat', 1, rate(income.crew + income.hand))
  put('sheepStat', 0, fmt(a.sheep(s), true))
  put('sheepStat', 1, `/${fmt(a.room(s))}`)
  // Each counter keeps room for the longest number it may show, so that nothing beside it moves.
  const crowd = a.room(s), most = fmt(crowd, true)
  slot('woolStat', longest(peaks[0] = Math.max(peaks[0], Math.abs(s.wool))))
  slot('sheepStat', (crowd < 1e5 ? wide(most.replace(/\d/g, '0')) : longest(crowd)) + wide(`/${fmt(crowd)}`))
  slot('cheeseStat', longest(peaks[1] = Math.max(peaks[1], a.cheese(s))))
  put('sheepStat', 2, game.stage === 'undo' ? '' : on(game, 'slits')?.halves ? t('maybe') : rate(a.lambs(s)))
  const undo = on(game, 'undo')
  Object.assign(music, { hushed: s.upgrades.includes('hush'), round: game.round, done: a.progress(s), plain: PLAIN.includes(undo ? layer(undo).map : '') })
  const made = a.cheeseRate(s)
  $('cheeseStat').hidden = made === null
  put('cheeseStat', 0, fmt(a.cheese(s), true))
  put('cheeseStat', 1, rate(made ?? 0))
  const endless = on(game, 'dream')?.endless, finished = game.stage === 'dream' ? !!endless : over()
  $('exit').hidden = !finished
  $('shop').hidden = $('store').hidden = finished && !endless
  if (finished) put('exit', 0, t(ENDS[game.stage]?.label ?? (following(game) ? LEAVE[game.stage]! : 'Go to bed')))
  document.body.dataset.stage = game.stage
  document.body.classList.toggle('falling', !!on(game, 'dream')?.broken)
  praise()
  paintWay()
  paintOffers()
  paintTip()
  tiles.get('probe')?.classList.toggle('aimed', view().aiming === 'probe')
}

let peaks = [0, 0]
/** How many digits wide a text is. */
const wide = (text: string) => [...text].reduce((n, c) => n + (c === ',' || c === '.' || c === 'i' ? 0.46 : c === 'M' ? 1.55 : /\d/.test(c) ? 1 : 1.1), 0)
const longest = (peak: number) => (config.digits === 'short' ? 5.5 : peak < 1e4 ? 5 : innerWidth <= 900 ? 5.5 : 6.6)
function slot(id: string, digits: number) {
  const el = $(id), w = digits.toFixed(1)
  if (el.style.getPropertyValue('--w') !== w) el.style.setProperty('--w', w)
}
function start(next: Game) {
  $('shop').classList.remove('open'); $('store').setAttribute('aria-expanded', 'false')
  peaks = [0, 0]
  if (game.stage === 'undo') lastView.close()
  game = settle(next)
  mood.plain = mood.stare = false; moult()
  if (!asleep) music.scene = next.stage
  Object.assign(income, { crew: 0, hand: 0, byHand: 0 })
  for (const pool of [tiles, signs]) { for (const el of pool.values()) el.remove(); pool.clear() }
  armed = ''
  chosen = null
  hinted = stuckAt = 0
  const undo = on(game, 'undo')
  quiet = on(game, 'planet')?.quiet.length ?? 0
  scale = on(game, 'space')?.size ?? undo?.layer ?? 0
  told = game.s.time > 3 ? game.s.time + 60 : 3; left = undo?.left ?? 0
  $('woolStat').querySelector('canvas')?.replaceWith(icon(act().coin?.icon ?? 'wool', 2.25))
  canvas.classList.toggle('shears', game.stage === 'farm')
  canvas.style.cursor = ''
  $('hand').textContent = t(view().hint)
  $('exit').querySelector('canvas')?.remove()
  $('exit').prepend(icon(following(game) || ENDS[game.stage] ? 'gate' : 'bed'))
  view().load(game.s)
  paint(); save()
}

let moving = false // the flock is on its way out
const total = () => (game.played ?? 0) + game.s.time
/** The acts that end a path, each in its own way. */
const ENDS: Partial<Record<Stage, { label: string; run: () => Promise<void> }>> = {
  dream: { label: 'Jump the fence', run: ending },
  slits: { label: 'Count them', async run() {
    sleep(true)
    await counted(act().sheep(game.s))
    game.ending = 'jump'; life.counted = true; praise(); save()
    deal()
  } },
}
async function dropOff() {
  sleep(true)
  game.ending = 'jump'; life.slept = true; save()
  music.plain = true
  await lastNight()
  goodNight()
}
$('exit').onclick = async () => {
  if (game.stage === 'undo') { dropOff(); return }
  const end = ENDS[game.stage]
  if (end) { end.run(); return }
  const next = following(game), played = total()
  if (next) {
    if (moving) return
    if (view().leave && config.motion !== 'less') {
      moving = true
      const main = document.querySelector('main')!
      main.inert = true; thud()
      await view().leave!()
      moving = main.inert = false
    }
    const old = copy()
    if (midway(game)) await another()
    start({ ...onward(game, next), played })
    sleep(false)
    if (path(game) === 'down') zoomIn(old); else zoomOut(old, home)
    return
  }
  sleep(true)
  if (game.day === 1 && game.s.time <= 17 * 60) life.early = true
  save()
  if (midway(game)) await another()
  const { day, path: way } = await night(game.day, Math.round(act().sheep(game.s)))
  start({ ...wakeUp(day, game.day === 1 ? { ...game, paths: [way] } : game), played })
  sleep(false)
}

/** Nothing is left but the fence. Jumping ends the game. Staying goes back to a field that never breaks. */
async function ending() {
  sleep(true)
  game.ending = 'falling'
  save()
  const choice = await finale(), s = game.s as Dream
  game.ending = choice
  if (choice === 'jump') { life.jumped = true; praise(); save(); deal(); return }
  life.stayed = true
  s.broken = 0
  s.endless = true
  $('night').hidden = true
  start(game)
  sleep(false)
  say('Someone is still awake.')
  hush = performance.now() + 7000
}
/** Whoever is chosen in the dark comes along from here on. */
async function pick(round: number) {
  sleep(true)
  const id = await bargain(round)
  if (!life.made.includes(id)) life.made.push(id)
  return id
}
/** Halfway along the second path. */
async function another() { const id = await pick(2); Object.assign(game, { round: 3, pacts: [...game.pacts, id] }) }
/**
 * It does not end there. After the first path the night goes back to the first fence, with one more beside the one that was
 * waiting there, and this time it goes the other way. After the second comes the last night.
 */
async function deal() {
  const played = total(), was = path(game)
  if (game.round === 1) {
    const id = await pick(1), next = { ...wakeUp(2, { ...game, round: 2, pacts: [...game.pacts, id], paths: [was, other(was)] }), played }
    await night(1, FIRST_NIGHT, was)
    start(next); sleep(false)
    return
  }
  const id = await pick(3)
  start({ ...lastly({ ...game, pacts: [...game.pacts, id] }), played })
  $('night').hidden = true
  sleep(false)
}
const finished = () => { if (game.stage === 'undo') goodNight(); else deal() }
function goodNight() {
  sleep(true)
  $('night').hidden = false
  for (const id of ['count', 'morning', 'choice']) $(id).hidden = true
  $('tally').textContent = ''
  const [title, time] = $('asleep').querySelectorAll('p'), again = $('asleep').querySelector('button')!
  const min = Math.floor(total() / 60)
  title.textContent = t('Good night.')
  time.textContent = min >= 60 ? t('{h} h {m} min awake', { h: String(Math.floor(min / 60)), m: String(min % 60) }) : t('{m} min awake', { m: String(min) })
  again.textContent = t('Start over')
  $('asleep').hidden = false
  again.onclick = () => { $('night').hidden = $('asleep').hidden = true; start(wakeUp(1)); sleep(false) }
}

let toastTimer = 0, hush = 0
/** Hands out any achievement that has just been earned. */
function praise() {
  if (performance.now() < hush) return // one line at a time on a small screen
  for (const m of MARKS) {
    if (life.marks.includes(m.id) || !m.when(game, life)) continue
    life.marks.push(m.id)
    $('toast').replaceChildren(icon(m.art), make('b', t(m.name)))
    $('toast').hidden = false
    clearTimeout(toastTimer)
    toastTimer = window.setTimeout(() => { $('toast').hidden = true }, 5000)
    chime()
    showMarks(!$('marks').hidden)
    return
  }
}
/** The menu shows either the settings or, once asked, only the achievements. */
function showMarks(on: boolean) {
  $('marks').hidden = !on
  $('menu').classList.toggle('won', on)
  $('cup').setAttribute('aria-expanded', String(on))
  $('cup').querySelector('b')!.textContent = `${life.marks.length}/${MARKS.length}`
  $('cup').querySelector('canvas')?.remove()
  $('cup').prepend(icon(on ? 'back' : 'cup', 2.25))
  if (on) $('marks').replaceChildren(...MARKS.map((m) => {
    const el = make('div'), about = make('div')
    about.append(make('p', t(m.name)), make('p', t(m.how)))
    el.append(icon(m.art), about)
    el.classList.toggle('on', life.marks.includes(m.id))
    return el
  }))
}

$('hand').onclick = () => { view().key(); paint() }
const point = (type: 'move' | 'down' | 'up' | 'leave') => (e: PointerEvent) => {
  const r = canvas.getBoundingClientRect()
  if (!e.isPrimary) return
  view().pointer(type, e.clientX - r.left, e.clientY - r.top, e.pointerType !== 'mouse')
}
// With something open, a press outside of it only closes it. Nothing underneath hears about it, though the map can still be dragged.
let closing = false
const opened = (e: PointerEvent) => (!!chosen && !$('card').classList.contains('peek')) || listing() || !$('menu').hidden ||
  (e.pointerType !== 'mouse' && !!pointed && !pointed.contains(e.target as Node))
$('view').addEventListener('pointerdown', (e) => {
  if (!e.isPrimary) return
  closing = !$('card').contains(e.target as Node) && opened(e)
  if (closing && !view().zoom) openCard(null)
}, true)
$('view').addEventListener('click', (e) => { if (closing && e.detail) { e.stopPropagation(); if (strayed < 9) openCard(null) } }, true)
/** Whether this press is only closing something, on a map that does not move. */
const mute = (e: PointerEvent) => closing && !view().zoom && (e.type !== 'pointermove' || e.buttons > 0)
// On a map that moves: one finger drags it, two zoom, and a touch that does neither is a tap.
const fingers = new Map<number, { x: number; y: number }>()
let strayed = 0
function drag(e: PointerEvent, type: 'down' | 'move' | 'up', onSign = false) {
  const v = view(), r = canvas.getBoundingClientRect(), p = { x: e.clientX - r.left, y: e.clientY - r.top }
  if (!v.zoom) { fingers.clear(); if (type === 'down') openCard(null); return }
  if (type === 'down') { if (!fingers.size) strayed = 0; fingers.set(e.pointerId, p); if (fingers.size > 1) strayed = 99; return }
  const was = fingers.get(e.pointerId)
  if (!was) return
  if (type === 'up') { fingers.delete(e.pointerId); if (e.type === 'pointerup' && strayed < 9 && !onSign) { if (closing) { openCard(null); return } const id = v.tap!(p.x, p.y); openCard(id === chosen ? null : id) } return }
  if (fingers.size === 1) {
    strayed += Math.hypot(p.x - was.x, p.y - was.y)
    if (strayed >= 9) v.pan!(p.x - was.x, p.y - was.y)
  } else {
    const other = [...fingers].find(([id]) => id !== e.pointerId)![1], gap = (q: { x: number; y: number }) => Math.hypot(q.x - other.x, q.y - other.y) || 1
    v.zoom(gap(p) / gap(was), (p.x + other.x) / 2, (p.y + other.y) / 2)
    v.pan!((p.x - was.x) / 2, (p.y - was.y) / 2)
  }
  fingers.set(e.pointerId, p)
}
canvas.addEventListener('pointermove', (e) => { if (mute(e)) return; drag(e, 'move'); point('move')(e) })
canvas.addEventListener('wheel', (e) => {
  if (!view().zoom) return
  e.preventDefault()
  const r = canvas.getBoundingClientRect()
  view().zoom!(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top)
}, { passive: false })
canvas.addEventListener('pointerdown', (e) => { if (mute(e)) return; canvas.setPointerCapture(e.pointerId); drag(e, 'down'); if (!closing || e.pointerType === 'mouse') point('down')(e) })
canvas.addEventListener('pointerup', (e) => { if (mute(e)) return; drag(e, 'up'); point('up')(e) })
canvas.addEventListener('pointercancel', (e) => { drag(e, 'up'); point('up')(e) })
canvas.addEventListener('pointerleave', point('leave'))
// A finger that starts on a sign moves the map just the same, and only a tap opens the sign.
for (const [name, type] of [['pointerdown', 'down'], ['pointermove', 'move'], ['pointerup', 'up'], ['pointercancel', 'up']] as const)
  $('signs').addEventListener(name, (e) => { if (e.pointerType !== 'mouse' && view().zoom) drag(e, type, true) })
$('signs').addEventListener('click', (e) => { if ((e as PointerEvent).pointerType !== 'mouse' && e.detail && view().zoom && strayed >= 9) e.stopPropagation() }, true)

// The tap that opens a card ends right where its buttons turn up. Only a press that started on the card counts for it.
let pressed = false
addEventListener('pointerdown', (e) => { pressed = $('card').contains(e.target as Node) }, true)
$('card').addEventListener('click', (e) => { if (e.detail && !pressed) { e.stopPropagation(); e.preventDefault() } }, true)

$('cup').onclick = () => { showMarks(!!$('marks').hidden); $('menu').scrollTop = 0 }
function openMenu(on: boolean) {
  showMarks(false)
  $('menu').hidden = !on
  $('gear').setAttribute('aria-expanded', String(on))
}
$('gear').onclick = () => openMenu($('menu').hidden === true)
explain($('gear'), 'gear')
for (const id of ['wool', 'sheep', 'cheese']) explain($(`${id}Stat`), id)
explain($('way'), 'way')
$('store').onclick = () => openStore(!listing())
{
  const c = $('way').querySelector('canvas')!, img = sheep(narrow() ? 9 : 13, 3, 0, 'r', false)
  c.width = img.width; c.height = img.height; c.style.width = `${img.width * 3}px`
  c.getContext('2d')!.drawImage(img, 0, 0)
}
addEventListener('pointerdown', (e) => {
  if (pointed && !pointed.contains(e.target as Node)) { pointed = null; armed = ''; paintTip() }
  if (!(e.target as HTMLElement).closest('#menu, #corner')) openMenu(false)
  if (listing() && !(e.target as HTMLElement).closest('#shop, #store')) openStore(false)
})
addEventListener('keydown', (e) => { if (e.key === 'Escape') { openStore(false); openMenu(false); openCard(null) } })


/** Puts the settings into effect, in every place that shows text. */
function configure() {
  localStorage.setItem(KEY + '-settings', JSON.stringify(config))
  Object.assign(locale, { lang: config.lang, digits: config.digits })
  document.documentElement.lang = config.lang === 'pt' ? 'pt-BR' : 'en'
  document.body.classList.toggle('still', config.motion === 'less')
  sound.volume = config.volume / 100
  music.volume = config.tune / 100
  for (const el of document.querySelectorAll<HTMLElement>('[data-t]')) el.textContent = t(el.dataset.t!)
  for (const el of document.querySelectorAll<HTMLElement>('[data-set]')) {
    const on = config[el.dataset.set as 'lang'] === el.dataset.value
    el.classList.toggle('on', on)
    el.setAttribute('aria-pressed', String(on))
    if (el.dataset.value === 'short') el.textContent = config.lang === 'pt' ? '1,23M' : '1.23M'
    if (el.dataset.value === 'e') el.textContent = config.lang === 'pt' ? '1,23e6' : '1.23e6'
  }
  $('gear').setAttribute('aria-label', t('Menu'))
  canvas.setAttribute('aria-label', t('Your land'))
  $('wide').textContent = t(document.fullscreenElement ? 'On' : 'Off')
  $('line').classList.remove('on')
  tipKey = ''
  // Prices and signs hold translated text, so build them again.
  for (const pool of [tiles, signs]) { for (const el of pool.values()) el.remove(); pool.clear() }
  $('hand').textContent = t(view().hint)
}
for (const el of document.querySelectorAll<HTMLElement>('[data-set]')) el.onclick = () => {
  Object.assign(config, { [el.dataset.set!]: el.dataset.value })
  configure(); paint()
}
$<HTMLInputElement>('volume').value = String(config.volume)
$('volume').oninput = () => { config.volume = Number($<HTMLInputElement>('volume').value); configure() }
$<HTMLInputElement>('tune').value = String(config.tune)
$('tune').oninput = () => { config.tune = Number($<HTMLInputElement>('tune').value); configure() }
$('volume').onchange = () => thud()
// Kept for the next visit, but browsers only allow it from a press, so the first one brings it back.
const widen = () => { document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {}) }
$('wide').parentElement!.hidden = !document.fullscreenEnabled
$('wide').onclick = () => { config.wide = !document.fullscreenElement; configure(); if (config.wide) widen(); else document.exitFullscreen() }
if (config.wide) addEventListener('pointerup', (e) => { if (config.wide && !document.fullscreenElement && !$('wide').contains(e.target as Node)) widen() }, { once: true, capture: true })
document.addEventListener('fullscreenchange', () => {
  // Whoever leaves it some other way does not want it back.
  if (!document.fullscreenElement && !document.hidden && config.wide) { config.wide = false; localStorage.setItem(KEY + '-settings', JSON.stringify(config)) }
  $('wide').textContent = t(document.fullscreenElement ? 'On' : 'Off') })

const box = $('loader').querySelector('textarea')!, trouble = $('loader').querySelector('p')!
$('copy').onclick = async () => {
  save()
  const code = btoa(JSON.stringify({ game, life }))
  try {
    await navigator.clipboard.writeText(code)
    $('copy').textContent = t('Copied')
    setTimeout(() => { $('copy').textContent = t('Copy save') }, 1500)
  } catch { $('loader').hidden = false; box.value = code; box.select() } // no clipboard here, so show it instead
}
$('paste').onclick = () => { $('loader').hidden = false; box.value = trouble.textContent = ''; box.placeholder = t('Paste a save here'); box.focus() }
$('cancel').onclick = () => { $('loader').hidden = true }
$('loader').onsubmit = (e) => {
  e.preventDefault()
  try {
    const raw = JSON.parse(atob(box.value.trim())), next = revive(raw.game)
    // Achievements from both farms are kept.
    if (Array.isArray(raw.life?.marks)) life.marks = [...new Set([...life.marks, ...raw.life.marks.filter((id: unknown) => MARKS.some((m) => m.id === id))])]
    $('loader').hidden = true
    openMenu(false)
    start(next)
    if (next.ending === 'jump') finished()
    else if (next.ending === 'falling') ending()
  } catch { trouble.textContent = t('That is not a save from this game.') }
}
// Two presses, so a stray click cannot wipe the farm.
let sure = 0
$('reset').onclick = () => {
  if (sure) { clearTimeout(sure); sure = 0; $('reset').textContent = t('Start over'); openMenu(false); start(wakeUp(1)); return }
  $('reset').textContent = t('Press again to erase the farm')
  sure = window.setTimeout(() => { sure = 0; $('reset').textContent = t('Start over') }, 3000)
}

let last = performance.now(), nextPaint = 0
function advance(now: number) {
  const real = Math.min(3600, ((now - last) / 1000) * speed), since = (now - clicked) / 1000; last = now
  if (asleep || real <= 0) return 0
  const { s } = game, before = s.wool
  let result: number[] | void = undefined
  // Bigger steps after a long pause, so coming back to the tab does not freeze it.
  const step = real > 60 ? (game.stage === 'planet' ? 2 : 1) : 0.25
  const span = real * drowse(since), began = s.time
  for (let dt = span; dt > 0 && !act().done(s); dt -= step) {
    const whole = !on(game, 'dream')?.broken
    result = act().tick(s, Math.min(dt, whole ? step : 0.1))
    if (on(game, 'dream')?.broken) break // the fall is never skipped, even after time away
  }
  if (result) view().ticked?.(result)
  // Time awake is counted as it was lived, however fast it went by in there.
  if (span !== real) game.played = (game.played ?? 0) + (s.time - began) * (real / span - 1)
  const k = 1 - Math.exp(-real / 3)
  income.crew += ((s.wool - before) / real - income.crew) * k
  income.hand += (income.byHand / real - income.hand) * k
  income.byHand = 0
  return real
}
let clicked = -1e9, helps = 0
for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => { clicked = performance.now() }, true)
/** Does what a click would, for whoever agreed to it. */
function help(dt: number) {
  if (!pact('hands') || over() || (helps += dt) < 0.4) return
  helps = 0; helped = true
  const v = view()
  if (v.help) v.help(); else v.key()
  helped = false
}
function frame(now: number) {
  const dt = Math.min(0.1, advance(now))
  if (!asleep && game.stage === 'dream' && over()) ending()
  if (!asleep) {
    if (now > nextPaint || (on(game, 'space')?.size ?? 0) > scale) { nextPaint = now + 100; paint() }
    help(dt)
    // Every so often they all look up at once.
    const every = [0, 41, 23, 0][game.round - 1]
    mood.stare = every > 0 && (now / 1000) % every > every - 1.4
    view().frame(dt)
    const color = game.round > 1 && wash(game.round, act().progress(game.s))
    if (color) tint(canvas.getContext('2d')!, color)
    placeSigns()
  }
  requestAnimationFrame(frame)
}
setInterval(() => { if (!asleep) save() }, 10000)
addEventListener('visibilitychange', () => { if (document.hidden && !asleep) save() })
addEventListener('pagehide', () => { if (!asleep) save() })
// Only the tab being played may save. Any other one catches up when it is looked at again.
addEventListener('storage', (e) => { if (e.key === KEY && (document.hidden || !document.hasFocus())) stale = true })
const catchUp = () => { if (stale && !document.hidden) location.reload() }
addEventListener('visibilitychange', catchUp)
addEventListener('focus', catchUp)
addEventListener('pointerdown', catchUp)

// The maps of later acts are drawn in spare moments, so that entering one takes no time.
const ahead = () => {
  // Only in what is left of a frame, so that nobody notices.
  if (!('requestIdleCallback' in window)) { if (!(prepareCountry(1) && preparePlanet(1))) setTimeout(ahead, 60); return }
  requestIdleCallback((idle) => { while (idle.timeRemaining() > 5) if (prepareCountry(1) && preparePlanet(1)) return; setTimeout(ahead, 30) })
}
setTimeout(ahead, 1500)

// For testing: game.go('country', 2) jumps to an act, game.speed = 20 hurries it along.
if (import.meta.env.DEV) Object.assign(window, { game: {
  get view() { return view() }, get now() { return game }, get act() { return act() }, get speed() { return speed }, set speed(n) { speed = n },
  missing, life, config,
  deal, go: (stage: Stage, day: number, change = {}, wool = 0, round = 1, pacts: string[] = [], paths: ('up' | 'down')[] = [['house', 'body', 'cell', 'slits'].includes(stage) ? 'down' : 'up']) => { const g = enter(day, stage, wool, round, pacts, day > 1 ? paths : []); Object.assign(g.s, change); start(g) },
} })

for (const id of ['wool', 'sheep', 'cheese']) $(`${id}Stat`).prepend(icon(id, 2.25))
$('gear').prepend(icon('menu', 2.25))
configure()
start(game)
if (game.ending === 'jump') finished()
else if (game.ending === 'falling') ending()
else if (away >= 1) say(t(act().coin?.away ?? '{n} wool while you were away', { n: fmt(away) }))
requestAnimationFrame(frame)
