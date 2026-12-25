// The last night, seen on the same maps as every act before it. Those views draw, and this one only listens and hushes.
import { fill, type Row } from './act.ts'
import { CAPS, newCountry } from './country.ts'
import type { CountryView } from './countryView.ts'
import { FIELDS, newFarm } from './farm.ts'
import type { FarmView } from './farmView.ts'
import { CITIES, newPlanet } from './planet.ts'
import type { PlanetView } from './planetView.ts'
import { newSpace } from './space.ts'
import type { SpaceView } from './spaceView.ts'
import { mood, moult } from './sprites.ts'
import { HUSHES, LAST, asleep, hush, layer, waking, type Undo } from './undo.ts'
import { PIXEL, tint, type View } from './view.ts'

interface Maps { farm: FarmView; country: CountryView; planet: PlanetView; space: SpaceView }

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

  constructor(canvas: HTMLCanvasElement, maps: Maps, onHush: () => void) { this.canvas = canvas; this.maps = maps; this.onHush = onHush }
  load(s: Undo) { this.s = s; this.on = -1; this.zs = []; this.mouse = null }

  private get map(): FarmView | CountryView | PlanetView | SpaceView {
    const { map } = layer(this.s)
    return map === 'farm' || map === 'country' || map === 'planet' ? this.maps[map] : this.maps.space
  }
  private open() {
    const { s } = this, { map } = layer(s)
    this.on = s.layer
    this.was = [...s.up]
    // Closer to home they look the way they used to.
    mood.plain = s.layer > 2; moult()
    if (map === 'planet') this.stage = { ...newPlanet(4, 0), opened: [0, 1, 2, 3, 4, 5], won: [0, 1, 2, 3, 4, 5], upgrades: ['axes', 'wells', 'coats', 'rafts'], pushes: 0 }
    else if (map === 'country') this.stage = { ...newCountry(3, 0), owned: CAPS.map(() => true), upgrades: ['road'], cart: 1e9 }
    else if (map === 'farm') this.stage = { ...newFarm(1), stray: 1e9 }
    else this.stage = { ...newSpace(4, 0), size: { cosmos: 3, stars: 1, planets: 0 }[map], known: s.up.map(() => true), upgrades: ['plug', 'shades'], comet: 1e9 }
    this.maps.space.backdrop = this.maps.planet.backdrop = true
    this.sync()
    this.map.load(this.stage)
  }
  /** Shows the map what is still awake. */
  private sync() {
    const { s, stage } = this, { map } = layer(s)
    if (map === 'cosmos' || map === 'stars') stage.star = s.up
    else if (map === 'planets') stage.body = s.up
    else if (map === 'planet') { for (let i = 0; i < s.up.length; i++) stage.cover[i] = s.up[i] * 100; stage.quiet = [...CITIES.keys()].filter((i) => s.up[i] > 0) }
    else if (map === 'country') stage.flock = s.up.map((u, i) => u * CAPS[i])
    else {
      stage.fields = FIELDS.findIndex((f) => f.cap >= s.left) + 1
      stage.coats.length = Math.min(stage.coats.length, s.left)
      while (stage.coats.length < s.left) stage.coats.push(1)
      stage.flock = s.left
    }
  }
  /** No longer needed, so the maps go back to being games of their own. */
  close() { this.maps.space.backdrop = this.maps.planet.backdrop = false; mood.plain = false; moult() }

  pan(dx: number, dy: number) { const m = this.map; if ('pan' in m) m.pan(dx, dy) }
  zoom(by: number, x: number, y: number) { const m = this.map; if ('zoom' in m) m.zoom(by, x, y) }
  pointer(type: 'move' | 'down' | 'up' | 'leave', x: number, y: number, touch: boolean) { this.mouse = type === 'leave' || touch ? null : { x: x / PIXEL, y: y / PIXEL } }

  /** The place under a point that is still awake, or the closest one there is. */
  private node(x: number, y: number) {
    const { s, map } = this
    if (this.on !== s.layer) return -1
    if ('nodeAt' in map) {
      const i = map.nodeAt(x, y)
      if (s.layer === LAST) return i
      if (i >= 0 && s.up[i] === 1) return i
    }
    let best = -1, near = 14
    for (let i = 0; i < s.up.length; i++) {
      if (s.up[i] !== 1) continue
      const [u, v] = map.whereIs(i), d = Math.hypot(u - x, v - y)
      if (d < near) { near = d; best = i }
    }
    return best
  }
  private do(i: number) {
    const { s } = this, before = s.left
    if (i < 0) return
    if (!hush(s, i)) { if (s.hushes < 1) this.no = 0.4; return }
    this.onHush()
    if (s.layer !== LAST) return
    this.sync()
    this.maps.farm.send(before - s.left, i)
  }
  tap(x: number, y: number) { this.do(this.node(x / PIXEL, y / PIXEL)); return null }
  key() { if (this.s.hushes >= 1) this.do(this.s.layer === LAST ? 0 : waking(this.s)) }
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
    const k = s.layer === LAST ? 0.55 + 0.3 * asleep(s) : 0.1 + 0.4 * asleep(s)
    tint(ctx, `rgb(${[108, 118, 186].map((c) => Math.round(255 + (c - 255) * k)).join()})`)
    for (let i = 0; i < s.up.length; i++) {
      if (this.was[i] === 1 && s.up[i] < 1 && zs.length < 70 && (s.up.length < 400 || Math.random() < 0.06)) { const [x, y] = this.map.whereIs(i); zs.push({ x, y, age: 0 }) }
      this.was[i] = s.up[i]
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
    if (s.layer === LAST && s.left <= 1) return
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
