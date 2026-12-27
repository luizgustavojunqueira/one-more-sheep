import { fmt, has, hash, nearest, noise, type Row } from './act.ts'
import { FIELDS, HERD, LUCKY, SWATHE, count, goal, fetch, idle, RIPE_SECONDS, ripen, shear, strayWool, type Farm } from './farm.ts'
import { Layer, PIXEL, Slow, Wave, daylight, fit, still, strips, tint, type At, type Job, type Spot, type View } from './view.ts'
import { drawing } from './icons.ts'
import { WINDOWS, belled, building, curly, dog, duck, gilded, horned, lying, make, person, sheep, tree, type Building, type Plant } from './sprites.ts'
import { Scenery } from './scenery.ts'

const REACH = 34

interface Rect { x: number; y: number; w: number; h: number }
interface Beast { x: number; y: number; tx: number; ty: number; wait: number; look: 'l' | 'r'; hop: number; born: number; phase: number; u?: number; v?: number; u0?: number; v0?: number }
interface Prop { x: number; y: number; size: number; kind: Plant | Building; field: number; img?: HTMLCanvasElement; made?: number }

const WILD = new Set<string>(['oak', 'fruit', 'pine', 'bush', 'hay'])
const mod = (a: number, n: number) => ((a % n) + n) % n

/** Land for a number of sheep, one square unit each. Past a thousand they stand closer and closer, or nobody could make them out. */
const room = (n: number) => (n <= HERD ? n : HERD * (n / HERD) ** 0.4)

/** Each field wraps one side of the land, so what you own is always a rectangle. */
function layout(mirror: boolean) {
  const side = Math.sqrt(FIELDS[0].cap)
  const all: Rect = { x: -side / 2, y: -side / 2, w: side, h: side }
  const plots = [{ ...all }], owned = [{ ...all }]
  for (let i = 1; i < FIELDS.length; i++) {
    const area = room(FIELDS[i].cap) - room(FIELDS[i - 1].cap)
    const p = { ...all }
    const dir = (i - 1) % 4
    if (dir % 2 === 0) { p.w = area / all.h; p.x = (dir === 0) !== mirror ? all.x + all.w : all.x - p.w; all.w += p.w; all.x = Math.min(all.x, p.x) }
    else { p.h = area / all.w; p.y = dir === 1 ? all.y + all.h : all.y - p.h; all.h += p.h; all.y = Math.min(all.y, p.y) }
    plots.push(p); owned.push({ ...all })
  }
  return { plots, owned }
}

const GRASS = [[126, 182, 88], [138, 190, 92], [120, 178, 98], [146, 192, 90], [118, 172, 84], [134, 184, 102], [152, 190, 96], [124, 184, 92], [112, 166, 96], [142, 186, 88], [130, 180, 94], [118, 178, 90], [140, 188, 96], [126, 174, 90], [148, 190, 94], [122, 180, 98]]

/** A cheese seen from the front, from white to ripe. */
const wheel = (d: number, ripe: number) => make(`cheese ${d} ${ripe}`, d, d, (g) => {
  g.fillStyle = ['#f6efdc', '#f2dda0', '#eebf5a', '#e8932c'][ripe]
  if (d < 4) g.fillRect(0, 0, d, d); else { g.fillRect(1, 0, d - 2, d); g.fillRect(0, 1, d, d - 2) }
  g.fillStyle = 'rgba(90,50,20,.35)'; g.fillRect(d > 3 ? 1 : 0, d - 1, d > 3 ? d - 2 : d, 1)
})

export class FarmView implements View<Farm> {
  hint = 'Shear'
  private s!: Farm
  private ctx: CanvasRenderingContext2D
  private ground = new Slow()
  /** The fence as it stands. After a purchase it slides from the old edge of the land to the new one. */
  private fence!: Rect
  private painted = 1 // how many fields the picture of the ground shows
  private slid = 1 // how far the fence has come, from 0 to 1
  private before = document.createElement('canvas') // the newest field as it was, still growing wild
  private plots: Rect[] = []
  private owned: Rect[] = []
  private props: Prop[] = []
  private scenery!: Scenery
  private clock = 0
  private beasts: Beast[] = []
  private crew: { x: number; y: number; tx: number; ty: number }[] = []
  private bits: { x: number; y: number; vx: number; vy: number; life: number; gold?: boolean }[] = []
  private cam = { x: 0, y: 0, scale: 0 }
  private mouse: { x: number; y: number } | null = null
  private canvas: HTMLCanvasElement
  private onShear: (wool: number, sheep: number, at?: { x: number; y: number }) => void

  constructor(canvas: HTMLCanvasElement, onShear: (wool: number, sheep: number, at?: { x: number; y: number }) => void) {
    this.canvas = canvas
    this.onShear = onShear
    this.ctx = canvas.getContext('2d')!
  }

  pointer(type: 'move' | 'down' | 'up' | 'leave', x: number, y: number, touch: boolean) {
    if (type === 'leave' || (type === 'up' && touch)) { this.mouse = null; return }
    this.mouse = { x: x / PIXEL, y: y / PIXEL }
    this.hovers = !touch
    if (type === 'down' && this.onStray()) this.bring()
  }
  private hovers = false
  private onStray() {
    const p = this.strayAt()
    return p && this.mouse && Math.hypot(p.x - this.mouse.x, p.y - this.beastSize * 0.6 - this.mouse.y) < Math.max(14, this.beastSize) ? p : null
  }
  look() {
    const p = this.hovers ? this.onStray() : null
    return p && { x: p.x * PIXEL, y: (p.y - this.beastSize * 1.5) * PIXEL, rows: ['Lost sheep', ['Wool', `+${fmt(strayWool(this.s))}`]] as Row[] }
  }

  /** Where a lost sheep is waiting, in drawn pixels: outside the fence, away from the sign. */
  private strayAt() {
    const { s, land, cam, canvas } = this
    if (!(s.stray < 0) || !cam.scale) return null
    const W = canvas.width, H = canvas.height, l = (land.x - cam.x) * cam.scale + W / 2, top = (land.y - cam.y) * cam.scale + H / 2
    const w = land.w * cam.scale, h = land.h * cam.scale, sign = this.spot(), sway = Math.sin(s.stray * 0.5) * 6
    if (l > this.beastSize * 1.3) return { x: sign?.dx === 1 ? l / 2 : l + w + l / 2, y: top + h * 0.4 + sway, look: sign?.dx === 1 ? 'r' : 'l' }
    return { x: W / 2 + sway * 4, y: sign?.dy === 1 ? Math.max(this.beastSize, top - 14) : Math.min(H - 5, top + h + this.beastSize + 8), look: Math.cos(s.stray * 0.5) > 0 ? 'r' : 'l' }
  }
  private bring() {
    const p = this.strayAt(), got = fetch(this.s)
    if (!p || !got) return
    const at = this.toWorld(p.x, p.y)
    for (let k = 0; k < 30; k++) this.bits.push({ x: at.x, y: at.y - (this.beastSize * 0.5) / this.cam.scale, vx: (Math.random() - 0.5) * 80, vy: -30 - Math.random() * 40, life: 0.8 })
    this.come = at
    this.onShear(got, -1, { x: p.x * PIXEL, y: (p.y - this.beastSize * 1.5) * PIXEL })
  }
  private come: { x: number; y: number } | null = null // where the next sheep walks in from

  load(s: Farm) {
    this.s = s
    Object.assign(this, layout(s.day % 2 === 0))
    this.beasts = []; this.crew = []; this.bits = []; this.naps = []
    this.cam.scale = 0
    this.painted = s.fields; this.slid = 1; this.fence = this.land; this.open = -1; this.shrunk = 1
    this.ground.forget()
    this.plant()
  }

  private plant() {
    this.props = []
    const { plots } = this
    const put = (kind: Prop['kind'], field: number, fx: number, fy: number, size: number) =>
      this.props.push({ kind, field, size, x: plots[field].x + plots[field].w * fx, y: plots[field].y + plots[field].h * fy })
    const home = plots[0]
    const house = { x: home.x + home.w * (this.s.day % 2 ? 0.2 : 0.8), y: home.y + 0.05 }
    const land = this.scenery = new Scenery(plots[2], house, this.s.day % 2 === 0)
    this.props.push({ kind: 'home', field: -1, size: 1.25, ...house })
    const orchard = plots[4], cols = Math.max(1, Math.round(orchard.w / 2)), rows = Math.max(1, Math.round(orchard.h / 2))
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) put('fruit', 4, (i + 0.5) / cols, (j + 0.7) / rows, 1.1)
    put('farm', 6, 0.5, 0.4, 3)
    put('church', 8, 0.5, 0.5, 4.4)
    put('school', 9, 0.5, 0.42, 4)
    const v = plots[10]
    for (let i = 0; i < 9; i++) put('house', 10, v.w > v.h ? (i + 0.5) / 9 : i % 2 ? 0.72 : 0.3, v.w > v.h ? (i % 2 ? 0.8 : 0.5) : (i + 0.8) / 9.3, 2.5)
    if (this.s.day === 2) {
      put('stand', 11, 0.5, 0.5, 5); put('station', 12, 0.5, 0.5, 5.5); put('hospital', 13, 0.5, 0.5, 6); put('hangar', 14, 0.5, 0.5, 6)
      const u = plots[15]
      for (let i = 0; i < 9; i++) put('house', 15, u.w > u.h ? (i + 0.5) / 9 : i % 2 ? 0.72 : 0.3, u.w > u.h ? (i % 2 ? 0.8 : 0.5) : (i + 0.8) / 9.3, 3)
    }
    // Buildings and fruit trees keep their feet dry.
    for (const p of this.props) if (p.kind !== 'home') for (let k = 0; k < 40 && (land.wet(p.x, p.y, 0.25) || land.wet(p.x, p.y - 0.4, 0.25)); k++) p.y -= 0.1
    for (let i = 0; i < (this.s.day === 2 ? 4000 : 2600); i++) {
      // Thick around the first fields, where every tree is seen up close, and thinner further out.
      const wide = i < 260 ? 16 : i < 2600 ? 84 : 130, x = (hash(i, 7) - 0.5) * wide, y = (hash(i, 19) - 0.5) * wide
      if (i >= 2600 && Math.abs(x) < 42 && Math.abs(y) < 42) continue
      const field = plots.findIndex((p) => x > p.x - 0.5 && x < p.x + p.w + 0.5 && y > p.y - 0.3 && y < p.y + p.h + 0.9)
      if (field === 0 || land.wet(x, y, 0.3) || land.onRoad(x, y, 0.3) || Math.hypot(x - house.x, y - house.y) < 1.3) continue
      const patch = land.patch(x, y), roll = hash(i, 3), kindOf = hash(i, 43)
      if (patch === 'plough' || roll > { wood: 0.62, meadow: 0.13, clover: 0.09, wheat: 0.1, plough: 0 }[patch]) continue
      const kind = patch === 'wheat' ? 'hay' : kindOf < 0.24 ? 'bush' : kindOf < (patch === 'wood' ? 0.55 : 0.3) ? 'pine' : 'oak'
      const size = { hay: 0.6, bush: 0.55, pine: 1.1, oak: 1.2, fruit: 1 }[kind] * (0.85 + hash(i, 31) * 0.6)
      if (this.props.some((p) => Math.hypot(p.x - x, (p.y - y) * 1.6) < (p.size + size) * 0.33)) continue
      this.props.push({ kind, field: field < 0 ? 99 : field, x, y, size })
    }
    this.props.sort((a, b) => a.y - b.y)
  }

  private wave = new Wave()
  /** Each purchase works somewhere: at its own building, with the crew, or on the land. */
  bought(id: string) {
    const { cam, canvas, land } = this, W = canvas.width, H = canvas.height
    if (!cam.scale || id === 'field' || id === 'sheep') return null
    const own = this.yard().find((o) => o.name === id), house = this.props.find((p) => p.kind === 'home')!, man = this.crew[this.crew.length - 1]
    const at = own ? { x: own.x, y: own.y - own.size / 2 } : ['shepherd', 'crew1', 'gold'].includes(id) && man ? { x: man.x, y: man.y - 0.3 } : ['clover1', 'dog'].includes(id) ? { x: house.x, y: house.y } : { x: land.x + land.w / 2, y: land.y + land.h / 2 }
    const x = (at.x - cam.x) * cam.scale + W / 2, y = (at.y - cam.y) * cam.scale + H / 2
    this.ground.spread(x, y)
    this.wave.start(x, y)
    return { x: x * PIXEL, y: y * PIXEL }
  }

  /** What has been bought for the yard stands in a row beside the house, as far as there is land. */
  private yard(): { x: number; y: number; name: string; size: number }[] {
    const { s, land, scenery } = this, house = this.props.find((p) => p.kind === 'home')!, way = s.day % 2 ? 1 : -1
    const list = ([['milk', 0.42], ['cellar', 0.62], ['hut', 0.95], ['crew2', 1.15]] as [string, number][]).filter(([id]) => has(s, id)), out: { x: number; y: number; name: string; size: number }[] = []
    let x = house.x + way * 0.75
    for (const [id, size] of list) {
      x += way * size * 0.5
      for (let k = 0; k < 30 && (scenery.wet(x, house.y, size * 0.4) || scenery.onRoad(x, house.y, size * 0.4)); k++) x += way * 0.12
      if (x - size * 0.6 < land.x || x + size * 0.6 > land.x + land.w) break
      out.push({ x, y: house.y + 0.32, name: id === 'cellar' && has(s, 'cellar2') ? 'cellar2' : id, size })
      x += way * (size * 0.5 + 0.12)
    }
    return out
  }

  private get land() { return this.owned[this.s.fields - 1] }
  /** Sheep keep their size on the land, so they look smaller as the farm grows. Never too small to make out. */
  private get beastSize() { return Math.max(5, Math.round(this.cam.scale * 0.5)) }
  private toWorld(x: number, y: number) {
    return { x: (x - this.canvas.width / 2) / this.cam.scale + this.cam.x, y: (y - this.canvas.height / 2) / this.cam.scale + this.cam.y }
  }

  /** Cuts whichever full fleece is nearest the shears, one at a time. */
  private work() {
    if (!this.mouse || !this.cam.scale || this.s.hand < 1) return
    // The big shears wait until they can take a whole swathe.
    const wide = has(this.s, 'shears2')
    if (wide && this.s.hand < SWATHE) return
    const p = this.toWorld(this.mouse.x, this.mouse.y), size = this.beastSize / this.cam.scale
    const reach = REACH / PIXEL / this.cam.scale + size * 0.3
    let best = -1, near = reach
    const under: [number, number][] = []
    for (let i = 0; i < Math.min(this.s.coats.length, this.beasts.length); i++) {
      if (this.s.coats[i] < (has(this.s, 'shears2') ? 0.5 : 1)) continue
      const b = this.beasts[i], d = Math.hypot(b.x - p.x, b.y - size * 0.4 - p.y)
      if (d < reach) under.push([d, i])
      if (d < near) { near = d; best = i }
    }
    if (!wide) { if (best >= 0) this.cut(best); return }
    if (!under.length) return
    for (const [, i] of under.sort((a, b) => a[0] - b[0]).slice(0, SWATHE)) this.cut(i)
    this.s.hand = 0; this.sweep = 0.25
  }

  /** The same, for people without a pointer. */
  key() {
    if (this.s.stray < 0) { this.bring(); return }
    this.cut(this.s.coats.indexOf(Math.max(...this.s.coats)))
  }

  private sweep = 0 // seconds the swathe just cut stays lit
  private cut(i: number) {
    const lucky = i === this.s.golden, b = this.beasts[i], got = shear(this.s, i, true)
    if (!got) return
    this.puff(i, lucky ? 24 : 7, lucky)
    if (lucky && b) {
      // Its neighbours are ready at once, and show it.
      const near = this.beasts.map((o, k) => [Math.hypot(o.x - b.x, o.y - b.y), k]).filter(([, k]) => k !== i).sort((p, q) => p[0] - q[0]).slice(0, LUCKY).map(([, k]) => k)
      ripen(this.s, near)
      for (const k of near) this.puff(k, 3, true)
      const at = this.whereIs(i)
      this.onShear(got, -2, { x: at[0] * PIXEL, y: at[1] * PIXEL })
      return
    }
    this.onShear(got, i)
  }

  private puff(i: number, n: number, gold = false) {
    const b = this.beasts[i]
    if (!b) return
    b.hop = 0.25
    if (this.bits.length < (this.beasts.length > 120 ? 120 : 400)) for (let k = 0; k < n; k++)
      this.bits.push({ x: b.x, y: b.y - (this.beastSize * 0.5) / this.cam.scale, vx: (Math.random() - 0.5) * 50, vy: -20 - Math.random() * 35, life: gold ? 1 : 0.6, gold })
  }

  ticked(list: number[]) {
    for (const i of list) {
      this.puff(i, 2)
      const b = this.beasts[i], c = this.crew[Math.floor(Math.random() * this.crew.length)]
      if (b && c) { c.tx = b.x - 0.5; c.ty = b.y + 0.05 }
    }
  }

  private layer = new Layer()
  /** Seconds since the gate opened, or -1 while it is shut. */
  private open = -1
  private left: (() => void) | null = null
  /** Opens the gate and lets everyone out along the road. */
  leave() {
    this.open = 0
    return new Promise<void>((done) => { this.left = done })
  }
  /** On the last night: those asleep, each where it lay down. */
  private naps: Beast[] = []
  /** One of them, for a snore. */
  snore(): [number, number] | null { const b = this.naps[Math.floor(Math.random() * this.naps.length)], { cam, canvas } = this; return b ? [(b.x - cam.x) * cam.scale + canvas.width / 2, (b.y - cam.y) * cam.scale + canvas.height / 2 - this.beastSize * 0.6] : null }
  nodeAt(x: number, y: number) { return nearest(this.beasts.length, Infinity, (i) => { const [u, v] = this.whereIs(i); return Math.hypot(u - x, v - y) }) }
  whereIs(i: number): [number, number] {
    const b = this.beasts[i], { cam, canvas } = this
    return b ? [(b.x - cam.x) * cam.scale + canvas.width / 2, (b.y - cam.y) * cam.scale + canvas.height / 2 - this.beastSize * 0.4] : [-99, -99]
  }
  /** Some lie down, starting with those around one of them. The land shrinks to what the rest need. */
  send(n: number, first: number) {
    const at = this.beasts[first] ?? this.beasts[0]
    if (!at) return
    this.beasts.sort((a, b) => Math.hypot(b.x - at.x, b.y - at.y) - Math.hypot(a.x - at.x, a.y - at.y))
    this.naps.push(...this.beasts.splice(Math.max(1, this.beasts.length - n)))
    const { x, y, w, h } = this.fence
    this.painted = this.s.fields; this.slid = 1
    this.shrunk = still() ? 1 : 0; this.wider = { x, y, w, h }
    for (const b of this.beasts) { b.u = b.u0 = Math.max(0.03, Math.min(0.97, (b.x - x) / w)); b.v = b.v0 = Math.max(0.05, Math.min(0.98, (b.y - y) / h)) }
    // The rest close the gap: each keeps its place among the others, only spread out more evenly.
    const all = [...this.beasts].sort((a, b) => a.u0! - b.u0!), tall = Math.max(1, Math.round(Math.sqrt((all.length * h) / w))), even = (k: number, of: number) => 0.04 + (0.92 * (k + 0.5)) / of
    all.forEach((b, k) => { b.u = b.u0! * 0.25 + even(k, all.length) * 0.75 })
    for (let k = 0; k < all.length; k += tall) { const row = all.slice(k, k + tall).sort((a, b) => a.v0! - b.v0!); row.forEach((b, q) => { b.v = b.v0! * 0.25 + (0.1 + even(q, row.length) * 0.88) * 0.75 }) }
    if (still()) this.herd(0)
  }
  private shrunk = 1 // how far the fence has come in, from 0 to 1
  private wider: Rect = { x: 0, y: 0, w: 1, h: 1 } // where it was before that
  /** The fence comes in and takes everyone along, so that nobody is ever left outside. */
  private herd(dt: number) {
    this.shrunk = Math.min(1, this.shrunk + dt / 0.8)
    const k = this.shrunk * this.shrunk * (3 - 2 * this.shrunk), a = this.wider, b = this.land, mix = (p: number, q: number) => p + (q - p) * k
    const f = this.fence = this.shrunk === 1 ? b : { x: mix(a.x, b.x), y: mix(a.y, b.y), w: mix(a.w, b.w), h: mix(a.h, b.h) }
    for (const o of this.beasts) {
      const x = f.x + mix(o.u0 ?? 0.5, o.u ?? 0.5) * f.w, y = f.y + mix(o.v0 ?? 0.5, o.v ?? 0.5) * f.h
      if (Math.abs(x - o.x) > 0.002) o.look = x < o.x ? 'l' : 'r'
      o.x = x; o.y = y; o.phase += dt * 1.7; o.born = 99; o.hop = Math.max(0, o.hop - dt)
      // Still on their way, to whoever draws them.
      o.tx = x + (this.shrunk < 1 ? 0.1 : 0); o.ty = y; o.wait = Math.random() * 2
    }
  }
  private gate() {
    const { fence } = this, y = fence.y + fence.h, half = Math.max(0.9, 9 / this.cam.scale)
    return { x: Math.max(fence.x + half + 0.5, Math.min(fence.x + fence.w - half - 0.5, this.scenery.roadX(y))), y, half }
  }
  private rush(dt: number) {
    this.open += dt
    const { cam, beasts } = this, g = this.gate(), end = cam.y + this.canvas.height / 2 / cam.scale + 1.5
    // Slow to get going, then nobody can stop them.
    const pace = Math.hypot(this.fence.w, this.fence.h) * 0.62 * Math.min(1, Math.max(0, this.open - 0.35) / 0.7) ** 1.5
    let out = 0
    for (let i = 0; i < beasts.length; i++) {
      const b = beasts[i], lane = hash(i, 5) - 0.5, past = b.y >= g.y - 0.05
      b.born = 99; b.phase += dt * 1.7; b.hop = Math.max(0, b.hop - dt)
      if (b.y > end) { out++; continue }
      const tx = past ? this.scenery.roadX(b.y + 1) + lane * (2 * g.half + (b.y - g.y) * 1.5) : g.x + lane * 1.7 * g.half, ty = past ? b.y + 1 : g.y + 0.1
      const d = Math.hypot(tx - b.x, ty - b.y) || 1, v = pace * (0.75 + hash(i, 6) * 0.5) * dt
      b.x += (tx - b.x) / d * Math.min(v, d); b.y += (ty - b.y) / d * Math.min(v, d)
      b.tx = b.x + (tx - b.x) * 9; b.ty = b.y + 9
      b.look = tx < b.x ? 'l' : 'r'
      if (this.open > 0.35 && b.hop === 0 && hash(i, Math.floor(this.open * 5)) > 0.8) b.hop = 0.25
    }
    if (out >= beasts.length * 0.985 || this.open > 4) { this.left?.(); this.left = null }
  }
  // Everything that stands on the land, kept from frame to frame. A hop of -1 means it casts no shadow.
  private items: { y: number; img: HTMLCanvasElement; x: number; top: number; w: number; h: number; hop: number }[] = []
  private used = 0
  private order: number[] = []
  private item(y: number, img: HTMLCanvasElement, x: number, top: number, w: number, h: number, hop = -1) {
    const o = this.items[this.used++]
    if (!o) { this.items.push({ y, img, x, top, w, h, hop }); return }
    o.y = y; o.img = img; o.x = x; o.top = top; o.w = w; o.h = h; o.hop = hop
  }

  private slide(dt: number) {
    if (this.slid >= 1) return
    this.slid = Math.min(1, still() ? 1 : this.slid + dt / 1.3)
    const a = this.owned[this.painted - 2], b = this.owned[this.painted - 1], k = this.slid * this.slid * (3 - 2 * this.slid)
    const mix = (p: number, q: number) => p + (q - p) * k, x = mix(a.x, b.x), y = mix(a.y, b.y)
    this.fence = this.slid === 1 ? b : { x, y, w: mix(a.x + a.w, b.x + b.w) - x, h: mix(a.y + a.h, b.y + b.h) - y }
    // It settles with a bump, and the flock feels it.
    if (this.slid === 1) for (const b of this.beasts) b.hop = 0.25
  }

  private move(dt: number) {
    const { s, fence: land } = this, n = s.coats.length
    // They line up at the door of the shed, a few at a time.
    const shed = has(s, 'crew2') ? this.yard().find((o) => o.name === 'crew2') : null
    if (shed) for (let k = 0; k < 7 && k + 2 < this.beasts.length; k++) {
      const b = this.beasts[k + 2], turn = (this.clock * 0.7 + k) % 7
      b.wait = 1
      if (turn > 6) { b.tx = shed.x + (shed.x > land.x + land.w / 2 ? -1 : 1) * 1.5; b.ty = Math.min(land.y + land.h - 0.1, shed.y + 1.2) } else { b.tx = shed.x; b.ty = Math.min(land.y + land.h - 0.1, shed.y + 0.25 + (6 - turn) * 0.42) }
    }
    if (this.beasts.length > n) this.beasts.length = n
    while (this.beasts.length < n) {
      const parent = this.beasts[Math.floor(Math.random() * this.beasts.length)]
      const from = this.come
      this.come = null
      if (from) { this.beasts.push({ x: from.x, y: from.y, tx: land.x + land.w * (0.3 + Math.random() * 0.4), ty: land.y + land.h * (0.4 + Math.random() * 0.4), wait: 1, look: 'r', hop: 0, born: 99, phase: 0 }); continue }
      const x = parent ? parent.x + 0.3 : land.x + land.w * 0.5, y = parent ? parent.y + 0.1 : land.y + land.h * 0.65
      this.beasts.push({ x, y, tx: x, ty: y, wait: Math.random() * 2, look: 'r', hop: 0, born: parent ? 0 : 99, phase: Math.random() * 9 })
    }
    // Restored saves arrive all at once, so scatter them instead of stacking.
    if (this.cam.scale === 0) for (const b of this.beasts) { b.x = b.tx = land.x + (0.1 + Math.random() * 0.8) * land.w; b.y = b.ty = land.y + (0.2 + Math.random() * 0.75) * land.h; b.born = 99 }
    const many = count(s) >= goal(s) * 0.9
    for (const b of this.beasts) {
      b.born += dt; b.hop = Math.max(0, b.hop - dt)
      const dx = b.tx - b.x, dy = b.ty - b.y, d = Math.hypot(dx, dy)
      if (d > 0.05 && !many) {
        const lost = b.x < land.x || b.x > land.x + land.w || b.y < land.y || b.y > land.y + land.h
        const v = Math.min(d, (lost ? 4 : 0.55) * dt)
        b.x += (dx / d) * v; b.y += (dy / d) * v; b.phase += dt
        b.look = dx < 0 ? 'l' : 'r'
      } else if ((b.wait -= dt) < 0) {
        b.wait = 1 + Math.random() * 5
        const far = Math.random() < 0.25
        const x = far ? land.x + Math.random() * land.w : b.x + (Math.random() - 0.5) * 4
        const y = far ? land.y + Math.random() * land.h : b.y + (Math.random() - 0.5) * 4
        const tx = Math.max(land.x + 0.4, Math.min(land.x + land.w - 0.4, x)), ty = Math.max(land.y + 0.5, Math.min(land.y + land.h - 0.1, y))
        // They wade across, but nobody stops to graze in the water.
        if (this.scenery.wet(tx, ty, 0.1)) b.wait = 0
        else { b.tx = tx; b.ty = ty }
      }
    }
    while (this.crew.length < Math.min(s.shepherds, 24)) {
      const x = land.x + Math.random() * land.w, y = land.y + (0.3 + Math.random() * 0.6) * land.h
      this.crew.push({ x, y, tx: x, ty: y })
    }
    let spare = this.beasts.length ? idle(s) : 0
    for (const c of this.crew) {
      const d = Math.hypot(c.tx - c.x, c.ty - c.y), v = Math.min(d, 2.5 * dt)
      if (d > 0.01) { c.x += ((c.tx - c.x) / d) * v; c.y += ((c.ty - c.y) / d) * v }
      // Nothing to shear: they go from one to the next with a comb, and tufts fly.
      else if (spare-- >= 1) {
        if (Math.random() < dt * 0.5) { const b = this.beasts[Math.floor(Math.random() * this.beasts.length)]; c.tx = b.x - 0.5; c.ty = b.y + 0.05 }
        else if (Math.random() < dt * 2.5) this.bits.push({ x: c.x + 0.4, y: c.y - (this.beastSize * 0.6) / this.cam.scale, vx: 8 + Math.random() * 14, vy: -26, life: 0.5 })
      }
    }
    for (const p of this.bits) { p.life -= dt; p.vy += 110 * dt; p.x += (p.vx * dt) / this.cam.scale; p.y += (p.vy * dt) / this.cam.scale }
    this.bits = this.bits.filter((p) => p.life > 0)
  }

  /** The land and everything around it, as seen from `cam`. */
  private *paintGround(g: CanvasRenderingContext2D, cam: At): Job {
    const { land, plots, scenery } = this, own = this.s.fields, { width: W, height: H } = g.canvas
    const clover = has(this.s, 'clover1') ? 2 : 0
    // The river only depends on the column, so its slope is worked out once for each.
    const river: number[] = [], lean: number[] = []
    for (let i = 0; i < W; i++) { const x = (i - W / 2) / cam.scale + cam.x; river[i] = scenery.riverY(x); lean[i] = 1 / Math.hypot(1, (scenery.riverY(x + 0.05) - river[i]) / 0.05) }
    const right = land.x + land.w, bottom = land.y + land.h
    yield* strips(g, (px, o, j) => {
      const y = (j - H / 2) / cam.scale + cam.y, road = scenery.roadX(y), row = Math.floor(y * 9) + 50, level = y > land.y && y < bottom
      for (let i = 0; i < W; i++, o += 4) {
        const x = (i - W / 2) / cam.scale + cam.x
        let k = -1
        if (level && x > land.x && x < right) for (k = 0; k < own; k++) { const p = plots[k]; if (x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h) break }
        const n = hash(i, j), lump = hash(Math.floor(x * 6), row)
        const over = scenery.over(x, y, n, Math.abs(y - river[i]) * lean[i], road)
        const c = over ?? (k >= 0 && k < own ? GRASS[k] : scenery.wild(x, y, lump))
        const d = over ? 0 : (n > 0.93 ? 14 : n < 0.06 ? -14 : 0) + (lump > 0.62 ? 4 : 0)
        px[o] = c[0] + d; px[o + 1] = c[1] + d; px[o + 2] = c[2] + d; px[o + 3] = 255
        if (!clover || over || k < 0 || k >= own) continue
        // A deeper green, with flowers wherever it was sown.
        { px[o] -= 20; px[o + 1] -= 2; px[o + 2] -= 16 }
        const small = cam.scale > 30 ? 1 : 0, bloom = hash(i >> small, j >> small)
        // In patches, the way it grows.
        if (bloom > 0.95 && noise(x * 0.9, y * 0.9) > 0.55) { const pink = hash(j >> small, i >> small) > 0.6; px[o] = 244; px[o + 1] = pink ? 176 : 242; px[o + 2] = pink ? 196 : 232 }
      }
    })
    yield* scenery.details(g, W, H, cam, (x, y) => x > land.x && x < right && y > land.y && y < bottom)
    if (own === this.painted) return
    const p = plots[own - 1], b = this.before, c = (b.width = Math.max(1, Math.round(p.w * cam.scale)), b.height = Math.max(1, Math.round(p.h * cam.scale)), b.getContext('2d')!)
    const left = Math.round((p.x - cam.x) * cam.scale + W / 2), above = Math.round((p.y - cam.y) * cam.scale + H / 2)
    yield* strips(c, (px, o, j) => {
      const y = (above + j - H / 2) / cam.scale + cam.y, road = scenery.roadX(y), row = Math.floor(y * 9) + 50
      for (let i = 0; i < b.width; i++, o += 4) {
        const x = (left + i - W / 2) / cam.scale + cam.x, n = hash(left + i, above + j), lump = hash(Math.floor(x * 6), row), col = Math.max(0, Math.min(W - 1, left + i))
        const over = scenery.over(x, y, n, Math.abs(y - river[col]) * lean[col], road), k = over ?? scenery.wild(x, y, lump)
        const d = over ? 0 : (n > 0.93 ? 14 : n < 0.06 ? -14 : 0) + (lump > 0.62 ? 4 : 0)
        px[o] = k[0] + d; px[o + 1] = k[1] + d; px[o + 2] = k[2] + d; px[o + 3] = 255
      }
    })
    this.painted = own; this.slid = 0; this.fence = this.owned[own - 2]
  }

  private light() {
    const t = Math.min(1, Math.log(Math.max(1, count(this.s))) / Math.log(goal(this.s)))
    return { t, color: daylight(this.s.day === 1 ? t : t * 0.5) }
  }
  /** Where the next field meets the land, in screen pixels, and which way it lies. */
  spot(): Spot | null {
    const next = this.plots[this.s.fields], { land: all, fence: land, cam, canvas } = this
    if (!next || !cam.scale) return null
    const dx = next.x >= all.x + all.w - 1e-6 ? 1 : next.x + next.w <= all.x + 1e-6 ? -1 : 0
    const dy = dx ? 0 : next.y > all.y ? 1 : -1
    // Halfway along the fence, unless the house is standing there.
    const home = this.props.find((p) => p.kind === 'home')!, place = (k: number) => ({ x: land.x + land.w * (dx ? 0.5 + dx / 2 : k), y: land.y + land.h * (dy ? 0.5 + dy / 2 : k) })
    const clear = (k: number) => { const p = place(k); return Math.hypot(p.x - home.x, p.y - home.y + 0.3) }
    const wide = 1 + 45 / PIXEL / cam.scale, { x, y } = place([0.5, 0.75, 0.25, 0.9].find((k) => clear(k) > wide) ?? 0.75)
    return { dx, dy, x: ((x - cam.x) * cam.scale + canvas.width / 2) * PIXEL, y: ((y - cam.y) * cam.scale + canvas.height / 2) * PIXEL }
  }

  frame(dt: number) {
    const { canvas, ctx } = this
    const [W, H] = fit(canvas)
    if (!W || !H) return
    this.slide(dt)
    if (this.open >= 0) this.rush(dt); else if (this.shrunk < 1) this.herd(dt); else { this.move(dt); this.work() }
    this.clock += dt; this.sweep = Math.max(0, this.sweep - dt)
    this.wave.step(dt, W, H)
    if (this.wave.on) this.beasts.forEach((b, i) => { if (!b.hop) { const [x, y] = this.whereIs(i); if (this.wave.hits(x, y)) b.hop = 0.25 } })

    const { land, cam } = this
    // Leaves a strip on every side for the sign that sells the next field.
    // While the house stands on the back fence, its roof has to fit as well.
    const roof = this.props.find((p) => p.kind === 'home')!
    const whole = (l: Rect) => { const head = Math.max(0.35, l.y - roof.y + roof.size); return { scale: Math.min((W - 24) / l.w, (H - 56) / (l.h + head)), cx: l.x + l.w / 2, cy: l.y + (l.h - head) / 2 } }
    const { scale, cx, cy } = whole(land)
    // While the fence comes in, the view stays right behind it.
    const near = this.shrunk < 1 ? whole(this.fence) : { scale, cx, cy }, ease = cam.scale ? 1 - Math.exp(-dt * (this.shrunk < 1 ? 14 : 2.2)) : 1
    cam.scale += (near.scale - cam.scale) * ease; cam.x += (near.cx - cam.x) * ease; cam.y += (near.cy - cam.y) * ease
    if (Math.abs(cam.scale / scale - 1) < 0.002) Object.assign(cam, { scale, x: cx, y: cy })

    // Painted for where the view is going, since that is where it stays.
    const goal = { x: cx, y: cy, scale }
    this.ground.update(W, H, [W, H, cx.toFixed(2), cy.toFixed(2), scale.toFixed(2), this.s.fields, has(this.s, 'clover1')].join(), goal, (g) => this.paintGround(g, goal))
    ctx.fillStyle = '#5c8c4e'; ctx.fillRect(0, 0, W, H)
    this.ground.draw(ctx, cam)
    const X = (x: number) => Math.round((x - cam.x) * cam.scale + W / 2)
    const Y = (y: number) => Math.round((y - cam.y) * cam.scale + H / 2)
    const { t, color } = this.light()
    const size = this.beastSize, { fence } = this
    // What the fence has not reached yet is still wild.
    if (this.slid < 1) {
      const p = this.plots[this.painted - 1], { width: bw, height: bh } = this.before
      const x0 = p.x < fence.x ? p.x : Math.max(p.x, Math.min(p.x + p.w, p.x >= this.owned[this.painted - 2].x + this.owned[this.painted - 2].w - 1e-6 ? fence.x + fence.w : p.x))
      const x1 = p.x < fence.x ? Math.min(p.x + p.w, fence.x) : p.x + p.w
      const y0 = p.y < fence.y ? p.y : p.y >= this.owned[this.painted - 2].y + this.owned[this.painted - 2].h - 1e-6 ? fence.y + fence.h : p.y
      const y1 = p.y < fence.y ? Math.min(p.y + p.h, fence.y) : p.y + p.h
      const sx = ((x0 - p.x) / p.w) * bw, sy = ((y0 - p.y) / p.h) * bh, sw = ((x1 - x0) / p.w) * bw, sh = ((y1 - y0) / p.h) * bh
      if (sw > 0 && sh > 0) ctx.drawImage(this.before, sx, sy, sw, sh, X(x0), Y(y0), X(x1) - X(x0), Y(y1) - Y(y0))
    }

    // Back and side fences sit behind the flock, the front one covers it.
    const l = X(fence.x), r = X(fence.x + fence.w), top = Y(fence.y), bottom = Y(fence.y + fence.h)
    const post = Math.max(3, Math.round(size * 0.35)), gap = Math.max(6, Math.round(size * 0.8))
    const rail = (y: number, from = l, to = r) => {
      ctx.fillStyle = '#6e4f3c'; ctx.fillRect(from, y - post + 1, to - from, 1); if (post > 4) ctx.fillRect(from, y - Math.round(post / 2) + 1, to - from, 1)
      ctx.fillStyle = '#8c6a4f'; for (let x = from; x <= to; x += gap) ctx.fillRect(x, y - post, post > 5 ? 2 : 1, post + 1)
      ctx.fillRect(to, y - post, post > 5 ? 2 : 1, post + 1)
    }
    rail(top)
    ctx.fillStyle = '#8c6a4f'
    for (let y = top; y < bottom; y += gap) { ctx.fillRect(l, y - post, post > 5 ? 2 : 1, post + 1); ctx.fillRect(r, y - post, post > 5 ? 2 : 1, post + 1) }
    ctx.fillStyle = '#6e4f3c'; ctx.fillRect(l, top, 1, bottom - top); ctx.fillRect(r, top, 1, bottom - top)

    const lit: [number, number, number][] = []
    // A large flock is put together pixel by pixel and drawn as one picture: a thousand separate ones are slow.
    const many = this.beasts.length + this.naps.length > 120, until = performance.now() + 1.2
    if (many) this.layer.clear(W, H)
    this.used = 0
    for (const p of this.props) {
      const wild = WILD.has(p.kind)
      // Trees are cleared as the fence goes past them.
      if (wild && p.kind !== 'fruit' && p.field < this.s.fields && (p.field < this.painted - 1 || (p.x > fence.x && p.x < fence.x + fence.w && p.y > fence.y && p.y < fence.y + fence.h))) continue
      const w = Math.round(p.size * cam.scale), x = X(p.x) - (w >> 1)
      let y = Y(p.y)
      if (w < 2 || x > W || x + w < 0 || y - w * 1.3 > H || y < 0) continue
      // Drawn for the size it will end up with, a few in each frame. Until then the old drawing is stretched.
      const fine = Math.max(2, Math.round(p.size * scale))
      if (!p.img || (p.made !== fine && performance.now() < until)) { p.img = wild ? tree(fine, p.kind as Plant) : building(p.kind as Building, fine); p.made = fine }
      const { img } = p, h = Math.round((img.height * w) / img.width)
      // Whatever stands south of the land must not hide the flock: trees go, buildings step back.
      if (p.field >= this.s.fields && y > bottom && y - h < bottom + 2 && x < r && x + w > l) { if (wild) continue; y = bottom + h + 3 }
      // Outside the fence nothing walks in front of it.
      if (many && (p.y < fence.y || p.y > fence.y + fence.h || p.x < fence.x || p.x > fence.x + fence.w)) ctx.drawImage(img, x, y - h, w, h)
      else this.item(p.y, img, x, y - h, w, h)
      if (!wild) for (const [fx, fy] of WINDOWS) lit.push([x + Math.round(w * fx), y - h + Math.round(w * fy), Math.max(1, Math.round(w * 0.12))])
    }
    // Ducks drift with the river, and turn back before they are out of sight.
    for (let i = 0; i < 5; i++) {
      const turn = this.clock * 0.05 + i * 1.9, x = this.plots[2].x + this.plots[2].w * (0.5 + 1.1 * Math.sin(turn)), y = this.scenery.riverY(x) + (i % 2 ? 0.1 : -0.08)
      if (Math.abs(x - this.scenery.roadX(y)) < 0.4) continue // under the bridge
      const img = duck(Math.max(3, Math.round(size * 0.34)), Math.cos(turn) < 0, i % 3 === 0)
      this.item(y, img, X(x) - (img.width >> 1), Y(y) - img.height + Math.round(Math.sin(this.clock * 2 + i) * 0.6), img.width, img.height)
    }
    for (const o of this.yard()) { const w = Math.max(5, Math.round(o.size * cam.scale)); this.item(o.y, drawing(o.name), X(o.x) - (w >> 1), Y(o.y) - w, w, w) }
    // The dog keeps going round the flock.
    if (has(this.s, 'dog') && this.open < 0) {
      const a = this.clock * 0.35, x = land.x + land.w * (0.5 + 0.44 * Math.cos(a)), y = land.y + land.h * (0.53 + 0.42 * Math.sin(a)), img = dog(Math.round(size * 1.15), Math.floor(this.clock * 8) % 2, -Math.sin(a) < 0)
      this.item(y, img, X(x) - (img.width >> 1), Y(y) - img.height, img.width, img.height)
    }
    const helper = person(Math.round(size * 1.15))
    const lad = has(this.s, 'hut') ? person(Math.max(4, Math.round(size * 0.8))) : null
    for (const c of this.crew) {
      this.item(c.y, helper, X(c.x) - (helper.width >> 1), Y(c.y) - helper.height, helper.width, helper.height)
      if (lad) this.item(c.y + 0.02, lad, X(c.x) - helper.width, Y(c.y) - lad.height + 1, lad.width, lad.height)
    }
    // Cheeses on a shelf by the cellar, which turn from white to orange as they ripen.
    const cellar = this.yard().find((o) => o.name.startsWith('cellar'))
    if (cellar && this.s.wheels.length) {
      const d = Math.max(2, Math.round(cam.scale * 0.13)), rows = 6
      this.s.wheels.slice(0, 24).forEach((w, i) => {
        const k = Math.min(3, Math.floor((w.age / RIPE_SECONDS) * 3))
        this.item(cellar.y + 0.3 + Math.floor(i / rows) * 0.01, wheel(d, k), X(cellar.x - 0.45) + (i % rows) * (d + 1), Y(cellar.y + 0.1) + Math.floor(i / rows) * (d + 1), d, d)
      })
    }
    for (const b of this.naps) { const x = X(b.x), y = Y(b.y); if (x < -size || y < 0 || x > W + size || y > H + size) continue; const img = lying(sheep(size, 3, 0, b.look, false)); this.item(b.y, img, x - (img.width >> 1), y - img.height, img.width, img.height) }
    for (let i = 0; i < this.beasts.length; i++) {
      const b = this.beasts[i], coat = this.s.coats[i] ?? 0
      const long = 1 + Math.max(0, Math.min(2, coat - 1)) * 0.3
      const w = b.born < 12 ? Math.max(4, Math.round(size * (0.55 + (0.45 * b.born) / 12))) : Math.round(size * long)
      const walking = Math.abs(b.tx - b.x) + Math.abs(b.ty - b.y) > 0.06
      let img = sheep(w, coat < 0.35 ? 0 : coat < 0.7 ? 1 : coat < 1 ? 2 : 3, walking ? Math.floor(b.phase * 5) % 2 : 0, t > 0.985 ? 'f' : b.look, this.s.day > 1 && i === 1)
      if (t <= 0.985 && w >= 8) {
        if (coat >= 1 && has(this.s, 'merino')) img = curly(img)
        if (i % 5 === 2 && has(this.s, 'merino')) img = horned(img, b.look === 'l')
        else if (i % 3 === 0 && has(this.s, 'dairy')) img = belled(img, b.look === 'l')
      }
      if (i === this.s.golden) img = gilded(img)
      // Whoever is still up is never hidden behind the sleepers.
      this.item(b.y + (this.naps.length ? 0.6 : 0), img, X(b.x) - (w >> 1), Y(b.y) - img.height, w, img.height, b.hop > 0 ? Math.round(Math.sin((b.hop / 0.25) * Math.PI) * size * 0.18) : 0)
    }
    const { items, order } = this
    if (order.length !== this.used) { order.length = 0; for (let i = 0; i < this.used; i++) order.push(i) }
    // Hardly anything changes places between two frames, so putting them back in order is quick.
    for (let i = 1; i < order.length; i++) {
      const k = order[i], y = items[k].y
      let j = i - 1
      for (; j >= 0 && items[order[j]].y > y; j--) order[j + 1] = order[j]
      order[j + 1] = k
    }
    for (const k of order) {
      const { img, x, top, w, h, hop } = items[k], sx = x + Math.round(w * 0.1), sw = Math.round(w * 0.72), sh = Math.max(1, Math.round(w * 0.08))
      if (many) { if (hop >= 0) this.layer.shade(sx, top + h - 1, sw, sh); if (img.width === w) this.layer.stamp(img, x, top - Math.max(0, hop)); else this.layer.stretch(img, x, top, w, h); continue }
      if (hop >= 0) { ctx.fillStyle = 'rgba(28,50,48,.22)'; ctx.fillRect(sx, top + h - 1, sw, sh) }
      ctx.drawImage(img, x, top - Math.max(0, hop), w, h)
    }
    const bit = Math.max(1, Math.round(size / 11))
    if (many) ctx.drawImage(this.layer.done(), 0, 0)
    if (this.open < 0) rail(bottom)
    else {
      const g = this.gate(), a = X(g.x - g.half), b = X(g.x + g.half), swing = Math.min(1, this.open / 0.35), tall = Math.max(5, post + 2)
      rail(bottom, l, a); rail(bottom, b, r)
      // The two halves swing outward.
      const long = (b - a) / 2, flat = Math.max(2, Math.round(long * (1 - swing))), drop = Math.round(long * 0.8 * swing)
      for (const [x, way] of [[a, 1], [b, -1]]) for (let i = 0; i <= flat; i++) {
        const y = bottom + Math.round((drop * i) / flat)
        ctx.fillStyle = i === 0 || i === flat ? '#5a3f30' : '#a37c5c'
        if (i === 0 || i === flat) ctx.fillRect(x + i * way, y - tall, 1, tall + 1); else { ctx.fillRect(x + i * way, y - tall + 1, 1, 1 + Math.ceil(drop / flat)); ctx.fillRect(x + i * way, y - Math.round(tall / 2), 1, 1 + Math.ceil(drop / flat)) }
      }
    }
    // Smoke from the chimney.
    const home = this.props.find((p) => p.kind === 'home')!, hs = home.size * cam.scale
    if (hs > 14) for (let i = 0; i < 4; i++) {
      const k = (this.clock * 0.16 + i / 4) % 1, w = Math.max(1, Math.round(hs * (0.05 + 0.08 * k)))
      ctx.fillStyle = `rgba(240,238,232,${(0.6 * (1 - k)).toFixed(2)})`
      ctx.fillRect(Math.round(X(home.x) + hs * (0.25 + 0.16 * k + 0.03 * Math.sin(k * 9 + i))), Math.round(Y(home.y) - hs * (0.86 + 0.5 * k)), w, w)
    }

    this.wave.draw(ctx)
    const lost = this.strayAt()
    if (lost) {
      const img = sheep(Math.round(size * 1.5), 3, Math.floor(this.s.stray * -3) % 2, lost.look, false), y = Math.round(lost.y - img.height - Math.abs(Math.sin(this.s.stray * 4)) * size * 0.25)
      ctx.fillStyle = 'rgba(28,50,48,.3)'; ctx.fillRect(Math.round(lost.x - size * 0.5), Math.round(lost.y) - 1, size, 2)
      ctx.drawImage(img, Math.round(lost.x - img.width / 2), y)
    }
    ctx.fillStyle = has(this.s, 'gold') ? '#f7c531' : '#fffdf4'
    for (const gold of [false, true]) {
      if (gold) ctx.fillStyle = '#f7c531'
      for (const p of this.bits) if (!!p.gold === gold) ctx.fillRect(X(p.x), Y(p.y), gold ? bit * 2 : bit, gold ? bit * 2 : bit)
    }

    tint(ctx, color)
    // Late in the day the crew carries lanterns.
    if (has(this.s, 'crew2') && this.open < 0 && t > 0.7) for (const c of this.crew) {
      const x = X(c.x) + Math.round(size * 0.35), y = Y(c.y) - Math.round(size * 0.45), n = Math.max(1, Math.round(size / 9))
      ctx.fillStyle = 'rgba(255,215,102,.2)'; ctx.fillRect(x - n * 2, y - n, n * 5, n * 3); ctx.fillRect(x - n, y - n * 2, n * 3, n * 5)
      ctx.fillStyle = '#ffd766'; ctx.fillRect(x, y, n, n)
    }

    if (t > 0.88 && this.s.day === 1) { ctx.fillStyle = '#ffd766'; for (const [x, y, w] of lit) ctx.fillRect(x, y, w, w) }

    if (this.mouse) {
      const R = REACH / PIXEL
      ctx.fillStyle = has(this.s, 'gold') ? '#ffd766' : '#fff'
      // The second ring closes as the big shears get ready for the next pass.
      if (this.sweep) { ctx.fillStyle = `rgba(255,253,244,${(this.sweep * 2).toFixed(2)})`; ctx.beginPath(); ctx.arc(this.mouse.x, this.mouse.y, R, 0, 7); ctx.fill(); ctx.fillStyle = has(this.s, 'gold') ? '#ffd766' : '#fff' }
      if (has(this.s, 'shears2')) for (let a = 0; a < 48 * Math.min(1, this.s.hand / SWATHE); a++) if (mod(a, 4) >= 2) ctx.fillRect(Math.round(this.mouse.x + Math.cos((a / 24) * Math.PI) * (R - 3)), Math.round(this.mouse.y + Math.sin((a / 24) * Math.PI) * (R - 3)), 1, 1)
      for (let a = 0; a < 48; a++) if (mod(a, 4) < 2) ctx.fillRect(Math.round(this.mouse.x + Math.cos((a / 24) * Math.PI) * R), Math.round(this.mouse.y + Math.sin((a / 24) * Math.PI) * R), 1, 1)
      ctx.fillRect(Math.round(this.mouse.x), Math.round(this.mouse.y), 1, 1)
    }
  }
}
