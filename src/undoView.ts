// The last night, seen on the same maps as every act before it. Those views draw, and this one only listens and hushes.
import { fill, nearest, type Row } from './act.ts'
import { CAPS, newCountry } from './country.ts'
import type { CountryView } from './countryView.ts'
import { FIELDS, newFarm } from './farm.ts'
import type { FarmView } from './farmView.ts'
import { CITIES, newPlanet } from './planet.ts'
import type { PlanetView } from './planetView.ts'
import { newSpace } from './space.ts'
import { newHouse } from './house.ts'
import { LAST as LEAST, cap as holds, newBody } from './body.ts'
import type { BodyView } from './bodyView.ts'
import { LAST as DEEPEST, newCell } from './cell.ts'
import type { CellView } from './cellView.ts'
import type { HouseView } from './houseView.ts'
import { LAST as FINEST, cap, newSlits } from './slits.ts'
import type { SlitsView } from './slitsView.ts'
import type { SpaceView } from './spaceView.ts'
import { mood, moult } from './sprites.ts'
import { HUSHES, asleep, hush, last, layer, waking, type Map, type Undo } from './undo.ts'
import { PIXEL, tint, type View } from './view.ts'

interface Maps { farm: FarmView; country: CountryView; planet: PlanetView; space: SpaceView; house: HouseView; body: BodyView; cell: CellView; slits: SlitsView }
const all = <T,>(near: number[][], what: T) => near.map(() => what)
const sky = (size: number, near: number[][]) => ({ ...newSpace(4, 0), size, known: all(near, true), upgrades: ['plug', 'shades'], comet: 1e9, [size ? 'star' : 'body']: all(near, 1) })
/** Which map shows each step of the way back, and what that map is told: everything in it covered, and nothing left to do. */
const SHOWN: Record<Map, { on: keyof Maps; stage: (near: number[][]) => any }> = {
  cosmos: { on: 'space', stage: (near) => sky(3, near) }, stars: { on: 'space', stage: (near) => sky(1, near) }, planets: { on: 'space', stage: (near) => sky(0, near) },
  planet: { on: 'planet', stage: (near) => ({ ...newPlanet(4, 0), opened: [0, 1, 2, 3, 4, 5], won: [0, 1, 2, 3, 4, 5], upgrades: ['axes', 'wells', 'coats', 'rafts'], pushes: 0, cover: all(near, 100), quiet: [...CITIES.keys()] }) },
  country: { on: 'country', stage: () => ({ ...newCountry(3, 0), owned: CAPS.map(() => true), upgrades: ['road'], cart: 1e9, flock: [...CAPS] }) },
  house: { on: 'house', stage: () => newHouse(2) },
  body: { on: 'body', stage: (near) => { const s = { ...newBody(2), halves: LEAST }; return { ...s, full: near.map((_, i) => holds(s, i)) } } },
  cell: { on: 'cell', stage: () => ({ ...newCell(2), deep: DEEPEST }) },
  pens: { on: 'slits', stage: (near) => { const s = { ...newSlits(2), halves: FINEST, eye: -1e9 }; return { ...s, pens: all(near, cap(s)) } } },
  farm: { on: 'farm', stage: () => ({ ...newFarm(1), stray: 1e9 }) },
}
/** The maps close enough to home to look the way they used to. */
export const PLAIN = ['planet', 'country', 'farm', 'house', 'body']

export class UndoView implements View<Undo> {
  hint = 'Put them to sleep'
  private s!: Undo
  private canvas: HTMLCanvasElement
  private maps: Maps
  private onHush: () => void
  private on = -1 // the map that is up
  private stage: any = null // what the map being shown believes
  private was: number[] = []
  private zs: { x: number; y: number; age: number }[] = []
  private mouse: { x: number; y: number } | null = null
  private clock = 0
  private no = 0
  private next = 0 // seconds until the next snore

  constructor(canvas: HTMLCanvasElement, maps: Maps, onHush: () => void) { this.canvas = canvas; this.maps = maps; this.onHush = onHush }
  load(s: Undo) { this.s = s; this.on = -1; this.zs = []; this.mouse = null }

  private get map() { return this.maps[SHOWN[layer(this.s).map].on] }
  private open() {
    const { s } = this, { map, near } = layer(s)
    this.on = s.layer
    this.was = [...s.up]
    // Closer to home they look the way they used to.
    mood.plain = PLAIN.includes(map); moult()
    this.stage = SHOWN[map].stage(near)
    this.wake()
    this.sync()
    this.map.load(this.stage)
  }
  /** Shows the map who is still awake. Everyone else stays, lying down. */
  private sync() {
    const { s, stage } = this, { map } = layer(s)
    if (map !== 'farm') { (this.map as Exclude<Maps[keyof Maps], FarmView>).up = s.up; return }
    stage.fields = FIELDS.findIndex((f) => f.cap >= s.left) + 1
    stage.coats.length = Math.min(stage.coats.length, s.left)
    while (stage.coats.length < s.left) stage.coats.push(1)
    stage.flock = s.left
  }
  private wake() { for (const m of Object.values(this.maps)) if ('up' in m) m.up = null }
  /** No longer needed, so the maps go back to being games of their own. */
  close() { this.wake(); mood.plain = false; moult() }

  pan(dx: number, dy: number) { const m = this.map; if ('pan' in m) m.pan(dx, dy) }
  zoom(by: number, x: number, y: number) { const m = this.map; if ('zoom' in m) m.zoom(by, x, y) }
  pointer(type: 'move' | 'down' | 'up' | 'leave', x: number, y: number, touch: boolean) { this.mouse = type === 'leave' || touch ? null : { x: x / PIXEL, y: y / PIXEL } }

  /** The place under a point that is still awake, or the closest one there is. */
  private node(x: number, y: number) {
    const { s, map } = this
    if (this.on !== s.layer) return -1
    if ('nodeAt' in map) {
      const i = map.nodeAt(x, y)
      if (s.layer === last()) return i
      if (i >= 0 && s.up[i] === 1) return i
    }
    return nearest(s.up.length, 14, (i) => { if (s.up[i] !== 1) return Infinity; const [u, v] = map.whereIs(i); return Math.hypot(u - x, v - y) })
  }
  private do(i: number) {
    const { s } = this, before = s.left
    if (i < 0) return
    if (!hush(s, i)) { if (s.hushes < 1) this.no = 0.4; return }
    this.onHush()
    if (s.layer !== last()) return
    this.sync()
    this.maps.farm.send(before - s.left, i)
  }
  tap(x: number, y: number) { this.do(this.node(x / PIXEL, y / PIXEL)); return null }
  key() { if (this.s.hushes >= 1) this.do(this.s.layer === last() ? 0 : waking(this.s)) }
  spot() { return null }
  look() {
    const { mouse: m, s } = this
    if (!m || s.time > 60) return null
    const i = this.node(m.x, m.y)
    return i < 0 ? null : { rows: [fill('A click puts them to sleep, and those around may fall asleep too', {})] as Row[], x: m.x * PIXEL, y: (m.y - 6) * PIXEL }
  }

  frame(dt: number) {
    const { s, zs } = this
    if (this.on !== s.layer) this.open()
    this.clock += dt; this.no -= dt
    if (this.stage.time !== undefined) this.stage.time += dt
    this.sync()
    this.map.frame(dt)
    const ctx = this.canvas.getContext('2d')!, { width: W, height: H } = this.canvas
    if (!W || !H) return
    // Night comes down as they drop off.
    const k = s.layer === last() ? 0.55 + 0.3 * asleep(s) : 0.1 + 0.4 * asleep(s)
    tint(ctx, `rgb(${[108, 118, 186].map((c) => Math.round(255 + (c - 255) * k)).join()})`)
    for (let i = 0; i < s.up.length; i++) {
      if (this.was[i] === 1 && s.up[i] < 1 && zs.length < 70 && (s.up.length < 400 || Math.random() < 0.06)) { const [x, y] = this.map.whereIs(i); zs.push({ x, y, age: 0 }) }
      this.was[i] = s.up[i]
    }
    // Now and then one of the sleepers snores.
    if ((this.next -= dt) < 0 && zs.length < 70) {
      this.next = 0.45
      const i = Math.floor(Math.random() * s.up.length), at = s.layer === last() ? this.maps.farm.snore() : s.up[i] === 0 ? this.map.whereIs(i) : null
      if (at) zs.push({ x: at[0], y: at[1], age: 0 })
    }
    ctx.fillStyle = '#dfe4ff'
    for (const z of zs) {
      z.age += dt
      const x = Math.round(z.x + 3 + z.age * 5 + Math.sin(z.age * 4) * 2), y = Math.round(z.y - 4 - z.age * 12), n = z.age > 0.7 ? 5 : 4
      ctx.globalAlpha = Math.max(0, 1 - z.age / 1.8)
      ctx.fillRect(x, y, n, 1); ctx.fillRect(x, y + n - 1, n, 1)
      for (let q = 1; q < n - 1; q++) ctx.fillRect(x + n - 1 - q, y + q, 1, 1)
    }
    ctx.globalAlpha = 1
    this.zs = zs.filter((z) => z.age < 1.8)
    if (this.mouse && s.hushes >= 1) {
      const i = this.node(this.mouse.x, this.mouse.y)
      if (i >= 0) { const [x, y] = this.map.whereIs(i).map(Math.round), r = 6; ctx.fillStyle = '#ffffff'; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ctx.fillRect(x + a * r - (a > 0 ? 2 : 0), y + b * r, 3, 1); ctx.fillRect(x + a * r, y + b * r - (b > 0 ? 2 : 0), 1, 3) } }
    }
    if (s.layer === last() && s.left <= 1) return
    // Hushes to spare, bottom left: a moon for each.
    for (let q = 0; q < HUSHES; q++) {
      const ready = Math.max(0, Math.min(1, s.hushes - q)), x = 8 + q * 14 + (this.no > 0 ? (Math.floor(this.no * 20) % 2 ? 1 : -1) : 0), y = H - 20
      if (!q) { ctx.fillStyle = 'rgba(20,22,44,.72)'; ctx.fillRect(3, H - 24, HUSHES * 14 + 4, 19) }
      ctx.globalAlpha = ready >= 1 ? 1 : 0.35; ctx.fillStyle = '#ffe9b0'
      for (const [a, b, w] of [[3, 0, 4], [1, 1, 4], [1, 2, 3], [0, 3, 3], [0, 4, 3], [0, 5, 3], [1, 6, 3], [1, 7, 4], [3, 8, 4]]) ctx.fillRect(x + a, y + b, w, 1)
      ctx.globalAlpha = 1
      if (ready < 1) { ctx.fillStyle = '#f7c531'; ctx.fillRect(x, y + 11, Math.round(9 * ready), 1) }
    }
  }
}
