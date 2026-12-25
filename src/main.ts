import '@fontsource/jersey-15'
import './style.css'
import { dec, credit, fill, gap, pact, share, affordable, buy, brief, fmt, hash, per, type Gauge, type Offer, type Row } from './act.ts'
import { CAPS, type Country } from './country.ts'
import { CountryView } from './countryView.ts'
import { FarmView } from './farmView.ts'
import { FORKS, MARKS } from './achievements.ts'
import type { Farm } from './farm.ts'
import { ACTS, LEAVE, enter, following, newLife, onward, pace, settle, wakeIn, wakeUp, type Game, type Life, type Stage } from './game.ts'
import { locale, missing, t, type Digits, type Lang } from './i18n.ts'
import { finale, lastNight } from './finale.ts'
import { bargain } from './pactNight.ts'
import { PACTS, drowse } from './pacts.ts'
import { HOMEWARD, wash, whisper } from './strange.ts'
import { UndoView } from './undoView.ts'
import type { Undo } from './undo.ts'
import { DreamView } from './dreamView.ts'
import type { Dream } from './dream.ts'
import { icon, sign } from './icons.ts'
import { mood, moult, sheep } from './sprites.ts'
import { night } from './night.ts'
import { music } from './music.ts'
import { chime, meet, snip, sound, thud } from './sound.ts'
import { PlanetView } from './planetView.ts'
import { canStorm, cityLine, price as wall, ready, storm, target, type Planet } from './planet.ts'
import { SpaceView } from './spaceView.ts'
import { ROLES, probeCost, type Space } from './space.ts'
import { prepare as prepareCountry } from './countryView.ts'
import { prepare as preparePlanet } from './planetView.ts'
import { tint, type Card, type Spot, type View } from './view.ts'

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
const config = stored(KEY + '-settings', { lang: (navigator.language.startsWith('pt') ? 'pt' : 'en') as Lang, digits: 'short' as Digits, motion: 'full', volume: 60, tune: 50, moved: false })
const life: Life = stored(KEY + '-life', newLife())
let game: Game = read() ?? wakeUp(1)

/** Saves from when sheep were walked between counties. Nothing bought is lost. */
function fromCounties(s: Country & { drovers?: number; drove?: number; spill?: number; walks?: { to: number; n: number }[] }) {
  for (const walk of s.walks ?? []) s.flock[walk.to] += walk.n
  s.flock = s.flock.map((n, i) => Math.min(CAPS[i], n))
  // Full counties used to make cheese on their own, so they keep doing it.
  s.works = s.flock.map((n, i) => (s.owned[i] && n >= CAPS[i] * 0.8 ? ['creamery'] : []))
  s.upgrades = s.upgrades.map((id) => ({ horn: 'double', whistle: 'grand' })[id] ?? id).filter((id) => id !== 'gates')
  s.gangs = Math.min(12, s.drovers ?? 0)
  delete s.walks; delete s.drovers; delete s.drove; delete s.spill
}
function revive(raw: any): Game {
  const { day, stage, s, played = 0, ending, round = 1, pacts = [] } = raw as Game
  if (!(stage in ACTS) || !(day >= 1 && day <= 5) || typeof s?.wool !== 'number' || !(round >= 1 && round <= 4) || !Array.isArray(pacts)) throw new Error('not a save')
  const known = PACTS.flat().map((p) => p.id)
  const g: Game = { day, stage, played, ending, round, pacts: pacts.filter((id) => known.includes(id)), s: { ...enter(day, stage).s, ...s } }
  // The planet used to be won by ferry. That one starts over.
  if (stage === 'planet' && !(s as any).won) return { ...g, s: enter(day, stage).s }
  if (stage === 'country' && !(s as any).works) fromCounties(g.s as any)
  // The galaxies next door came later, so the last size has moved up one.
  const sky = g.s as Space
  if (stage === 'space' && sky.size === 2 && sky.star.length > 100) sky.size = 3
  // Leaps used to fly on past what they were aimed at.
  if (stage === 'space') { sky.shots = sky.shots.filter((v) => v.n !== undefined); sky.jumps = sky.jumps.filter((j) => j.n !== undefined) }
  // Springboards are gone, and those galaxies weave instead.
  if (stage === 'space') { sky.roles = sky.roles.map((r) => (r && !ROLES.includes(r) ? 'loom' : r)); if (!ROLES.includes(sky.last)) sky.last = 'loom' }
  // Before probes, nothing was hidden.
  if (stage === 'space' && !(s as any).known) { sky.known = (sky.size ? sky.star : sky.body).map(() => true); sky.seen = [] }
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
    const step = g.stage === 'planet' ? 2 : 0.5, gone = Math.min(3600, (Date.now() - raw.saved) / 1000) * pace(g)
    if (!g.ending || g.ending === 'stay') for (let k = 0; k < gone && !a.done(g.s) && !(g.s as Partial<Dream>).broken; k += step) a.tick(g.s, Math.min(step, gone - k))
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
    if (sheep < 0) { life.strays++; if (at) gain(wool, at); return }
    income.byHand += wool
    life.shorn++
    if (sheep === 1 && game.day > 1) life.black = true
    if (life.shorn === 1) say('Let the fleece grow back first')
  }),
  country: new CountryView(canvas, (wool, at) => { if (!helped) { thud(); chime(); life.deals++ } gain(wool, at) }),
  planet: new PlanetView(canvas, (ok, why) => { if (helped) return; if (ok) thud(); else if (why) say(why) }),
  space: new SpaceView(canvas, (ok, wool, at) => { if (ok && !helped) thud(); if (wool && at) { if (wool > 0) { life.comets++; chime() } gain(wool, at) } }),
  dream: new DreamView(canvas, meet),
}
const lastView = new UndoView(canvas, MAPS, () => { if (!helped) thud() })
const VIEWS: Record<Stage, View<any>> = { ...MAPS, undo: lastView }
const act = () => ACTS[game.stage]
const view = () => VIEWS[game.stage]
const over = () => act().done(game.s)

let lineTimer = 0
function say(text: string) {
  $('line').textContent = touch(text)
  $('line').classList.add('on')
  clearTimeout(lineTimer)
  lineTimer = window.setTimeout(() => $('line').classList.remove('on'), 7000)
}

function price(el: HTMLElement, o: Offer<any>, icons: boolean) {
  const key = `${o.full},${o.wool},${o.cheese},${o.sheep},${Math.ceil(o.wait ?? 0)}`
  if (el.dataset.key === key) return
  el.dataset.key = key
  if (o.full) el.textContent = t('full')
  else if (o.wait) el.textContent = `${Math.ceil(o.wait)}s`
  else if (o.sheep) el.replaceChildren(icon('sheep', 1.5), fmt(o.sheep))
  else if (!icons) el.textContent = fmt(o.wool)
  else el.replaceChildren(icon('wool', 1.5), fmt(o.wool), ...(o.cheese ? [icon('cheese', 1.5), fmt(o.cheese)] : []))
}

/** Says what is missing when a sign is clicked too early, so that the click does not seem lost. */
function lacking(o: Offer<any>, el: HTMLElement) {
  const wool = o.wool - game.s.wool - credit(game.s), milk = o.cheese - act().cheese(game.s)
  if (wool > 0) say(fill('{n} more wool needed', { n: fmt(Math.ceil(wool)) }))
  else if (milk > 0) say(game.stage === 'farm' && !game.s.upgrades.includes('cellar') ? 'This one costs cheese. Cheese takes a Milking stool and a Cellar' : fill('{n} more cheese needed', { n: fmt(Math.ceil(milk)) }))
  else if (short(o)) say(fill('Only {n} sheep can be spent now', { n: fmt(Math.max(0, act().spare(game.s))) }))
  el.firstElementChild?.animate([{ translate: '0' }, { translate: '-5px' }, { translate: '5px' }, { translate: '0' }], { duration: 220, easing: 'steps(6)' })
}

function purchase(id: string) {
  const el = tiles.get(id), box = el?.parentElement, at = box && el ? [...box.children].indexOf(el) : 0, keys = el?.matches(':focus-visible')
  const o = buy(act(), game.s, id)
  if (!o) return
  if (o.line) say(o.line)
  if (FORKS.flat().includes(id) && !life.taken.includes(id)) life.taken.push(id)
  view().bought?.()
  paint(); save()
  // On a keyboard, carry on from the same place in the row.
  if (keys && !el!.isConnected) ((box!.children[Math.min(at, box!.children.length - 1)] ?? ($('exit').hidden ? $('hand') : $('exit'))) as HTMLElement).focus()
}

/** What buying this would change, in numbers. */
function change(o: Offer<any>, gauge: Gauge<any> | null | undefined): Row[] {
  if (!gauge) return []
  const after = structuredClone(game.s)
  const [name, read, show, kind] = gauge, before = read(after)
  // What it does, not what it costs. The price has its own line.
  o.buy(after)
  const now = read(after)
  return now === before || (!kind && show(Math.abs(now - before)) === show(0)) ? [] : [[name, kind ? show(now) : gap(before, now, show)]]
}

/** The name of each act and what ends it. */
const AIMS: Record<Stage, [string, string]> = {
  farm: ['The farm', 'It ends when the last field is full'], country: ['The country', 'It ends when every county is full'], planet: ['The planet', 'It ends when sheep cover all of it, sea included'],
  space: ['Space', 'It ends when every galaxy is wrapped'], dream: ['The dream', 'It ends when the field can carry no more'], undo: ['The last night', 'It ends when one sheep is left'],
}
const done = () => share(Math.floor(Math.max(0, Math.min(1, act().progress(game.s))) * 100))
let shown = ''
function paintWay() {
  const box = $('way'), wide = $('view').clientWidth, k = Math.max(0, Math.min(1, act().progress(game.s))), x = Math.round((k * wide) / 3) * 3, key = [done(), x, wide].join()
  box.hidden = !!(game.s as Partial<Dream>).endless || !!(game.s as Partial<Dream>).broken
  if (key === shown) return
  shown = key
  const walker = box.querySelector('p')!
  box.querySelector('i')!.style.width = `${x}px`
  box.querySelector('b')!.textContent = done()
  walker.classList.toggle('back', k > 0.5)
  walker.style.transform = `translateX(${Math.max(0, Math.min(wide - walker.offsetWidth, k > 0.5 ? x - walker.offsetWidth : x - 39))}px)`
}

const NAMES: Record<string, string> = { gear: 'Menu' }
/** There may be sheep enough, but never all of them can be spent. */
const short = (o: Offer<any>) => !!o.sheep && act().spare(game.s) < o.sheep
function tipFor(id: string): Row[] {
  if (id === 'wool' || id === 'sheep' || id === 'cheese') return act().about(game.s, id, income)
  if (id === 'way') return [AIMS[game.stage][0], ['Done', done()], AIMS[game.stage][1]]
  if (id in NAMES) return narrow() ? [] : $($(id).dataset.panel!).hidden ? [NAMES[id]] : []
  const o = act().offers(game.s).find((o) => o.id === id)
  if (!o) return []
  const extra = [...change(o, act().gauge(o.id)), ...change(o, act().also?.(o.id))]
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
  const listed = narrow() && !!pointed?.closest('#shop'), on = !listed && pointed?.isConnected && pointed.offsetParent ? pointed : null, map = on ? null : view().look?.()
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
  for (const el of tiles.values()) el.classList.toggle('lost', !narrow() && !!el.dataset.rival && pointed?.dataset.tip === el.dataset.rival)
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
/** With a mouse a click buys. By touch the first tap explains and the second one buys. */
const press = (id: string) => (e: MouseEvent) => {
  if ((e as PointerEvent).pointerType === 'touch' && !narrow() && armed !== id) { armed = id; return }
  purchase(id)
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
      if (o.place) {
        // With a mouse the sign shows its card on hover, and a click on it buys. By touch or keyboard it opens the card.
        el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') openCard(o.id, true) })
        el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && $('card').classList.contains('peek')) openCard(null) })
      }
      if (o.place) el.onclick = (e) => { if ((e as PointerEvent).pointerType === 'mouse') { const now = act().offers(game.s).find((n) => n.id === o.id); if (!now) return; if (affordable(act(), game.s, now)) { openCard(null); purchase(o.id) } else lacking(now, el!); return } const keys = el!.matches(':focus-visible'); openCard(chosen === o.id ? null : o.id); if (keys && chosen) $('card').querySelector<HTMLElement>('button:not([hidden])')!.focus() }
      else { explain(el, o.id); const go = press(o.id); el.onclick = (e) => { const now = act().offers(game.s).find((n) => n.id === o.id); if (now && (narrow() ? !now.full && !now.wait && !affordable(act(), game.s, now) : short(now) && (e as PointerEvent).pointerType === 'mouse')) lacking(now, el!); go(e) } }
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

/** On a narrow screen the shop is a list behind a button, which says whether it is worth opening. */
const narrow = () => innerWidth <= 900
let retell = 0
function openStore(on: boolean) {
  $('shop').classList.toggle('open', on)
  $('store').setAttribute('aria-expanded', String(on))
  retell = 0
  if (on) { openPanel(null); openCard(null); $('shop').scrollTop = 0; paint() }
}
function paintStore(list: Offer<any>[]) {
  const box = $('store') as HTMLButtonElement, ready = list.some((o) => affordable(act(), game.s, o)), open = $('shop').classList.contains('open')
  const put = (tag: string, text: string) => { const el = box.querySelector(tag)!; if (el.textContent !== text) el.textContent = text }
  put('b', t('Upgrades')); put('small', list.length ? String(list.length) : '')
  box.classList.toggle('can', ready)
  box.disabled = !list.length
  if (!open) return
  if (!tiles.size || !narrow()) { openStore(false); return }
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

const rate = (n: number) => (narrow() && n >= 1e4 && n < 1e5 && config.digits === 'short' ? `${dec(Math.floor(n / 100) / 10)}k/s` : n < 1e5 ? per(n) : `${brief(n)}/s`)
const put = (id: string, i: number, text: string) => {
  const el = $(id).querySelectorAll('b, span, small')[i]
  if (el.textContent !== text) el.textContent = text
}
// Only for someone who has not worked it out, and again every half minute until they do.
const HINTS: Partial<Record<Stage, [(s: any) => boolean, string]>> = {
  farm: [(s) => s.day === 1 && s.bought === 0 && s.wool === 0 && s.time > 6, 'Pass the shears over your sheep'],
  country: [(s) => s.day === 2 && s.time > 5 && s.works.every((w: string[]) => !w.length), 'Click your house to choose what the county makes'],
  planet: [(s) => s.day === 3 && s.time > 8 && s.cover.filter((c: number) => c > 0).length < 9 && s.pushes >= 3, 'Click the grass to push the flock that way'],
  dream: [(s) => s.time > 14 && s.flock.length > 1 && s.flock.every((e: { level: number }) => !e.level), 'Drag a sheep onto one just like it'],
  space: [(s) => !s.size && s.time > 6 && s.body.filter((c: number) => c > 0).length < 2 && !s.shots.length, 'Click a planet to leap there'],
}
const GAP = 110
let hinted = 0, stuckAt = 0, quiet = 0, scale = 0, told = 0, left = 0
function paint() {
  const { s } = game, a = act(), hint = HINTS[game.stage]
  if (hint && !chosen && s.time > hinted && !$('line').classList.contains('on') && hint[0](s)) { hinted = s.time + 30; say(hint[1]) }
  // Nobody can buy land without cheese, so say where it comes from.
  if (game.stage === 'country' && !chosen && s.time > hinted && !$('line').classList.contains('on') && !act().cheeseRate(s)) {
    const land = a.offers(s).filter((o) => o.place)
    if (land.length && land.every((o) => o.cheese > a.cheese(s))) { hinted = s.time + 30; say('New counties cost cheese. Click a village and make it a creamery') }
  }
  // A full field and the wool for the next one, but nobody has noticed the sign.
  if (game.stage === 'farm') {
    const next = a.offers(s).find((o) => o.id === 'field')
    if (!next || a.sheep(s) < a.room(s) || !affordable(a, s, next)) stuckAt = s.time
    else if (s.time - stuckAt > 12 && s.time > hinted && !chosen && !$('line').classList.contains('on')) { hinted = s.time + 30; say('No room left. The sign sells more land') }
  }
  if (!config.moved && view().zoom && !chosen && onPhone() && !$('line').classList.contains('on')) {
    config.moved = true; configure()
    say('Drag to look around, and use two fingers to zoom')
  }
  if (game.stage === 'farm' && !life.strays && (s as Farm).stray < 0 && !s.upgrades.includes('dog') && !$('line').classList.contains('on')) say('A lost sheep. Click to bring it in')
  if (game.stage === 'country' && !life.deals && (s as Country).cart < 0 && !chosen && !$('line').classList.contains('on')) say('The wool merchant is passing. Click for free wool')
  if (game.stage === 'planet') {
    const n = (s as Planet).quiet.length, line = n > quiet && cityLine(s as Planet)
    if (line) say(line)
    quiet = n
  }
  if (game.stage === 'undo') {
    const u = s as Undo
    if (u.layer > scale) { say(HOMEWARD[u.layer]); zoomIn(copy()) }
    else if (u.left === 1 && left > 1) say('This one does not want to go.')
    scale = u.layer; left = u.left
  }
  // Something is not right with this place, and now and then it shows.
  if (game.round > 1 && s.time > told && !chosen && !$('line').classList.contains('on')) {
    const n = Math.floor(s.time / GAP), line = whisper(game.round, game.stage, n)
    told = (n + 1) * GAP
    if (line) say(line)
  }
  if (game.stage === 'space') {
    const sky = s as Space, { size } = sky
    if (!$('line').classList.contains('on') && !chosen) {
      if (size < 2 && !sky.sent && !sky.probes.length && s.time > hinted && s.wool >= probeCost(sky) && (size || s.time > 35)) { hinted = s.time + 30; say('There is more out there. Click the dark to send a probe') }
      else if (!life.comets && sky.comet < 0) say('A comet. Click to catch it')
    }
    if (size > scale) {
      say(['', 'The night sky has gone out.', 'The neighbours have noticed.', 'They no longer wait to be sent.'][size])
      zoomOut(copy())
    }
    scale = size
  }
  put('woolStat', 0, brief(s.wool))
  put('woolStat', 1, rate(income.crew + income.hand))
  put('sheepStat', 0, brief(a.sheep(s)))
  put('sheepStat', 1, `/${brief(a.room(s))}`)
  // Each counter keeps room for the longest number it may show, so that nothing beside it moves.
  const crowd = a.room(s), most = brief(crowd)
  slot('woolStat', longest(peaks[0] = Math.max(peaks[0], Math.abs(s.wool))))
  slot('sheepStat', (crowd < (narrow() ? 1e5 : 1e6) ? wide(most.replace(/\d/g, '0')) : longest(crowd)) + wide(`/${most}`))
  slot('cheeseStat', longest(peaks[1] = Math.max(peaks[1], a.cheese(s))))
  put('sheepStat', 2, game.stage === 'undo' ? '' : rate(a.lambs(s)))
  Object.assign(music, { round: game.round, done: a.progress(s), plain: game.stage === 'undo' && (s as Undo).layer > 2 })
  const made = a.cheeseRate(s)
  $('cheeseStat').hidden = made === null
  put('cheeseStat', 0, brief(a.cheese(s)))
  put('cheeseStat', 1, rate(made ?? 0))
  const endless = (s as Partial<Dream>).endless, finished = game.stage === 'dream' ? !!endless : over()
  $('exit').hidden = !finished
  $('shop').hidden = $('store').hidden = finished && !endless
  if (finished) put('exit', 0, t(endless ? 'Jump the fence' : following(game) ? LEAVE[game.stage]! : 'Go to bed'))
  document.body.dataset.stage = game.stage
  document.body.classList.toggle('falling', !!(s as Partial<Dream>).broken)
  praise()
  paintWay()
  paintOffers()
  paintTip()
  tiles.get('probe')?.classList.toggle('aimed', view().aiming === 'probe')
}

let peaks = [0, 0]
/** How many digits wide a text is. */
const wide = (text: string) => [...text].reduce((n, c) => n + (c === ',' || c === '.' || c === 'i' ? 0.46 : c === 'M' ? 1.55 : /\d/.test(c) ? 1 : 1.1), 0)
const longest = (peak: number) => (peak < 1e4 ? 5 : innerWidth <= 900 ? 5.5 : 6.6)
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
  quiet = (game.s as Partial<Planet>).quiet?.length ?? 0
  scale = (game.s as Partial<Space>).size ?? (game.s as Partial<Undo>).layer ?? 0
  told = game.s.time > 3 ? game.s.time + 60 : 3; left = (game.s as Partial<Undo>).left ?? 0
  $('woolStat').querySelector('canvas')?.replaceWith(icon(game.stage === 'undo' ? 'bed' : 'wool', 2.25))
  canvas.classList.toggle('shears', game.stage === 'farm')
  $('hand').textContent = t(view().hint)
  $('exit').querySelector('canvas')?.remove()
  $('exit').prepend(icon(following(game) || game.stage === 'dream' ? 'gate' : 'bed'))
  view().load(game.s)
  paint(); save()
}

/** The other way round: into the map, until something smaller fills the view. */
function zoomIn(old: HTMLCanvasElement) {
  if (config.motion === 'less' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  document.getElementById('fade')?.remove()
  old.id = 'fade'
  $('view').insertBefore(old, $('signs'))
  old.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(3)', opacity: 0.9, offset: 0.5 }, { transform: 'scale(7)', opacity: 0 }], { duration: 1500, easing: 'steps(30)' }).onfinish = () => old.remove()
}

const copy = () => {
  const c = document.createElement('canvas')
  c.width = canvas.width; c.height = canvas.height
  c.getContext('2d')!.drawImage(canvas, 0, 0)
  return c
}

/**
 * The view pulls back from the act just finished until all of the bigger map is in sight. Both pictures
 * shrink at the same speed, and the old one crumbles from its edges inward, so there is no frame around it.
 */
function zoomOut(old: HTMLCanvasElement) {
  if (config.motion === 'less' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  document.getElementById('fade')?.remove()
  old.id = 'fade'
  const box = $('view'), signs = $('signs'), g = old.getContext('2d')!, { width: W, height: H } = old
  box.insertBefore(old, signs)
  const picture = g.getImageData(0, 0, W, H), STEPS = 28, DEEP = 7, TIME = 1900
  // Which pixels go in which step.
  const when: number[][] = Array.from({ length: STEPS }, () => [])
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const far = Math.min(1, Math.hypot((x - W / 2) / (W / 2), (y - H / 2) / (H / 2)))
    when[Math.min(STEPS - 1, Math.floor(((1 - far) * 0.78 + hash(x, y) * 0.22) * STEPS))].push((y * W + x) * 4 + 3)
  }
  let gone = 0, began = 0
  signs.style.visibility = 'hidden'
  const step = (now: number) => {
    began ||= now
    const k = Math.min(1, (now - began) / TIME), e = k * k * (3 - 2 * k), s = DEEP ** (1 - e), w = (s - 1) / (DEEP - 1)
    const cw = box.clientWidth, ch = box.clientHeight, at = view().spot('home0'), x = at?.x ?? cw / 2, y = at?.y ?? ch / 2
    const px = x + (cw / 2 - x) * w, py = y + (ch / 2 - y) * w
    canvas.style.transformOrigin = `${x}px ${y}px`
    canvas.style.transform = `translate(${px - x}px, ${py - y}px) scale(${s})`
    old.style.transform = `translate(${px - cw / 2}px, ${py - ch / 2}px) scale(${s / DEEP})`
    const upTo = Math.min(STEPS, Math.floor((k / 0.62) ** 0.8 * STEPS))
    if (upTo > gone) {
      for (; gone < upTo; gone++) for (const o of when[gone]) picture.data[o] = 0
      g.putImageData(picture, 0, 0)
    }
    if (k < 1 && old.isConnected) { requestAnimationFrame(step); return }
    if (!old.isConnected) return
    old.remove(); canvas.style.transform = canvas.style.transformOrigin = ''; signs.style.visibility = ''
  }
  // In place before the first frame, or the map would flash by at its full size.
  step(performance.now()); began = 0
}

let moving = false // the flock is on its way out
const total = () => (game.played ?? 0) + game.s.time
$('exit').onclick = async () => {
  if (game.stage === 'dream') { ending(); return }
  if (game.stage === 'undo') {
    sleep(true)
    game.ending = 'jump'; life.slept = true; save()
    music.plain = true
    await lastNight()
    goodNight()
    return
  }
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
    start({ ...onward(game, next), played })
    zoomOut(old)
    return
  }
  sleep(true)
  if (game.day === 1 && game.s.time <= 45 * 60) life.early = true
  save()
  const day = await night(game.day, Math.round(act().sheep(game.s)))
  start({ ...wakeUp(day), played })
  sleep(false)
}

/** Nothing is left but the fence. Jumping ends the game. Staying goes back to a field that never breaks. */
async function ending() {
  sleep(true)
  game.ending = 'falling'
  save()
  const choice = await finale(t), s = game.s as Dream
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
/** It does not end there. One of them comes along, and everything starts over with it. */
async function deal() {
  sleep(true)
  const id = await bargain(game.round), played = total()
  if (!life.made.includes(id)) life.made.push(id)
  start({ ...wakeIn(game.round + 1, [...game.pacts, id]), played })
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
// On a map that moves: one finger drags it, two zoom, and a touch that does neither is a tap.
const fingers = new Map<number, { x: number; y: number }>()
let strayed = 0
function drag(e: PointerEvent, type: 'down' | 'move' | 'up', onSign = false) {
  const v = view(), r = canvas.getBoundingClientRect(), p = { x: e.clientX - r.left, y: e.clientY - r.top }
  if (!v.zoom) { fingers.clear(); if (type === 'down') openCard(null); return }
  if (type === 'down') { if (!fingers.size) strayed = 0; fingers.set(e.pointerId, p); if (fingers.size > 1) strayed = 99; return }
  const was = fingers.get(e.pointerId)
  if (!was) return
  if (type === 'up') { fingers.delete(e.pointerId); if (e.type === 'pointerup' && strayed < 9 && !onSign) { const id = v.tap!(p.x, p.y); openCard(id === chosen ? null : id) } return }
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
canvas.addEventListener('pointermove', (e) => { drag(e, 'move'); point('move')(e) })
canvas.addEventListener('wheel', (e) => {
  if (!view().zoom) return
  e.preventDefault()
  const r = canvas.getBoundingClientRect()
  view().zoom!(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top)
}, { passive: false })
canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); drag(e, 'down'); point('down')(e) })
canvas.addEventListener('pointerup', (e) => { drag(e, 'up'); point('up')(e) })
canvas.addEventListener('pointercancel', (e) => { drag(e, 'up'); point('up')(e) })
canvas.addEventListener('pointerleave', point('leave'))
// A finger that starts on a sign moves the map just the same, and only a tap opens the sign.
for (const [name, type] of [['pointerdown', 'down'], ['pointermove', 'move'], ['pointerup', 'up'], ['pointercancel', 'up']] as const)
  $('signs').addEventListener(name, (e) => { if (e.pointerType !== 'mouse' && view().zoom) drag(e, type, true) })
$('signs').addEventListener('click', (e) => { if ((e as PointerEvent).pointerType !== 'mouse' && e.detail && view().zoom && strayed >= 9) e.stopPropagation() }, true)

const panels = [$('gear')]
$('cup').onclick = () => { showMarks(!!$('marks').hidden); $('menu').scrollTop = 0 }
function openPanel(id: string | null) {
  showMarks(false)
  for (const b of panels) {
    const on = b.dataset.panel === id && $(id).hidden
    $(b.dataset.panel!).hidden = !on
    b.setAttribute('aria-expanded', String(on))
  }
}
for (const b of panels) { b.onclick = () => openPanel(b.dataset.panel!); explain(b, b.id) }
for (const id of ['wool', 'sheep', 'cheese']) explain($(`${id}Stat`), id)
explain($('way'), 'way')
$('store').onclick = () => openStore(!$('shop').classList.contains('open'))
{
  const c = $('way').querySelector('canvas')!, img = sheep(narrow() ? 9 : 13, 3, 0, 'r', false)
  c.width = img.width; c.height = img.height; c.style.width = `${img.width * 3}px`
  c.getContext('2d')!.drawImage(img, 0, 0)
}
addEventListener('pointerdown', (e) => {
  if (pointed && !pointed.contains(e.target as Node)) { pointed = null; armed = ''; paintTip() }
  if (!(e.target as HTMLElement).closest('.panel, #corner')) openPanel(null)
  if ($('shop').classList.contains('open') && !(e.target as HTMLElement).closest('#shop, #store')) openStore(false)
})
addEventListener('keydown', (e) => { if (e.key === 'Escape') { openStore(false); openPanel(null); openCard(null) } })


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
$('wide').onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.() }
document.addEventListener('fullscreenchange', () => { $('wide').textContent = t(document.fullscreenElement ? 'On' : 'Off') })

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
    openPanel(null)
    start(next)
    if (next.ending === 'jump') finished()
    else if (next.ending === 'falling') ending()
  } catch { trouble.textContent = t('That is not a save from this game.') }
}
// Two presses, so a stray click cannot wipe the farm.
let sure = 0
$('reset').onclick = () => {
  if (sure) { clearTimeout(sure); sure = 0; $('reset').textContent = t('Start over'); openPanel(null); start(wakeUp(1)); return }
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
  const span = real * pace(game) * drowse(since), began = s.time
  for (let dt = span; dt > 0 && !act().done(s); dt -= step) {
    const whole = !(s as Partial<Dream>).broken
    result = act().tick(s, Math.min(dt, whole ? step : 0.1))
    if ((s as Partial<Dream>).broken) break // the fall is never skipped, even after time away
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
  const s = game.s as any
  if (game.stage === 'planet') { const p = s as Planet, i = target(p).find((i) => canStorm(p, i)); if (i !== undefined && ready(p, i) > wall(p, i) * 1.2) storm(p, i) }
  if (!(s.leaps < 1) && !(s.pushes < 1)) view().key()
  helped = false
}
function frame(now: number) {
  const dt = Math.min(0.1, advance(now))
  if (!asleep && game.stage === 'dream' && over()) ending()
  if (!asleep) {
    if (now > nextPaint || (game.s as Partial<Space>).size !== undefined && (game.s as Space).size > scale) { nextPaint = now + 100; paint() }
    help(dt)
    // Every so often they all look up at once.
    const every = [0, 41, 23, 0][game.round - 1]
    mood.stare = every > 0 && (now / 1000) % every > every - 1.4
    view().frame(dt)
    const color = wash(game.round, act().progress(game.s))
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
  deal, go: (stage: Stage, day: number, change = {}, wool = 0, round = 1, pacts: string[] = []) => { const g = enter(day, stage, wool, round, pacts); Object.assign(g.s, change); start(g) },
} })

for (const id of ['wool', 'sheep', 'cheese']) $(`${id}Stat`).prepend(icon(id, 2.25))
$('gear').prepend(icon('menu', 2.25))
configure()
start(game)
if (game.ending === 'jump') finished()
else if (game.ending === 'falling') ending()
else if (away >= 1) say(t('{n} wool while you were away', { n: fmt(away) }))
requestAnimationFrame(frame)
