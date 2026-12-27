import { fmt, has, hash, nearest, type Row } from './act.ts'
import { BEDS, HOME, LAST, STEP, TALL, THINGS, along, blocked, lay, most, room, scout, type Crumb, type House, type Point, type Trail } from './house.ts'
import { Board } from './board.ts'
import { disc, lying, sheep } from './sprites.ts'
import { PIXEL, type Spot, type View } from './view.ts'

const WHY = { home: 'Start the trail at the hole', crumb: 'End the trail on a crumb', blocked: 'There is furniture in the way' }
export class HouseView extends Board implements View<House> {
  hint = 'Open a trail to the closest crumb'
  private s!: House
  private say: (text: string) => void
  private sound: (what: 'trail' | 'foot' | 'cut') => void
  private U = 1
  private ox = 0
  private oy = 0
  private side = false // on a wide window the floor lies on its side, with the hole on the left
  private floor = document.createElement('canvas')
  private floorKey = ''
  private drawn: Point[] = []
  private print: { x: number; y: number; age: number } | null = null
  private pops: { n: number; age: number }[] = []
  private wool = 0
  private stepped = false

  constructor(canvas: HTMLCanvasElement, say: (text: string) => void, sound: (what: 'trail' | 'foot' | 'cut') => void) { super(canvas); this.say = say; this.sound = sound }
  load(s: House) { this.s = s; this.drawn = []; this.print = null; this.pops = []; this.wool = s.wool; this.cut = 0; this.stepped = !!s.step }

  private at(p: Point): [number, number] { const { U, ox, oy } = this; return this.side ? [ox + p.y * U, oy + p.x * U] : [ox + p.x * U, oy + p.y * U] }
  private back(x: number, y: number): Point { const { U, ox, oy } = this; return this.side ? { x: (y - oy) / U, y: (x - ox) / U } : { x: (x - ox) / U, y: (y - oy) / U } }
  private ring(x: number, y: number, r: number, turn: number) { this.ctx.fillStyle = '#ffd766'; for (let a = 0; a < 6.28; a += 4 / r) this.ctx.fillRect(Math.round(x + Math.cos(a + turn) * r), Math.round(y + Math.sin(a + turn) * r), 1, 1) }

  protected measure() {
    const { W, H } = this
    this.side = W > H
    this.U = this.side ? Math.min(H - 6, (W - 8) / (TALL + 0.3)) : Math.min(W, (H - 14) / (TALL + 0.02))
    this.ox = this.side ? Math.max(0, (W - this.U * TALL) / 2) : (W - this.U) / 2
    this.oy = this.side ? (H - this.U) / 2 : 10 + (H - 10 - this.U * TALL) / 2
  }
  /** Tiles, the wall with its hole, and the feet of the furniture. The tiles grow with every halving. */
  private paintFloor() {
    const { W, H, U, s, floor } = this, key = [W, H, s.halves].join()
    if (key === this.floorKey) return
    this.floorKey = key; floor.width = W; floor.height = H
    const g = floor.getContext('2d')!, tile = Math.round(U * 0.24 * 1.16 ** s.halves), [hx, hy] = this.at(HOME), img = g.createImageData(W, H), px = new Uint32Array(img.data.buffer)
    for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o++) {
      const u = x - Math.round(hx) + tile * 100, v = y - Math.round(hy) + tile * 100, light = (Math.floor(u / tile) + Math.floor(v / tile)) % 2, speck = hash(x, y) > 0.94
      px[o] = u % tile === 0 || v % tile === 0 ? 0xff40242b : light ? (speck ? 0xff6f464f : 0xff664049) : speck ? 0xff8c606a : 0xff845862
    }
    g.putImageData(img, 0, 0)
    // Moonlight through the window.
    g.fillStyle = 'rgba(190,200,255,.13)'
    for (const [u, v] of [[0.56, 0.44], [0.56, 0.68], [0.8, 0.44], [0.8, 0.68]]) { const [x, y] = this.at({ x: u, y: v }); for (let k = 0; k < U * 0.21; k++) g.fillRect(Math.round(x - k * 0.25), Math.round(y + k), Math.round(U * 0.2), 1) }
    // The wall, and the hole they live in.
    const { side } = this, deep = Math.round(side ? hx : hy), strip = (from: number, w: number, c: string) => { g.fillStyle = c; if (side) g.fillRect(from, 0, w, H); else g.fillRect(0, from, W, w) }
    strip(0, deep, '#241d38'); strip(deep - 5, 5, '#c9b8a0'); strip(deep - 1, 1, '#8f7f78')
    disc(g, side ? hx - 2 : hx, side ? hy : hy - 2, 9, '#120d1f')
    for (const o of THINGS) {
      const [x, y] = this.at(o), r = o.r * U
      disc(g, x + 3, y + 4, r, 'rgba(18,13,31,.45)'); disc(g, x, y, r, '#5a3b2c'); disc(g, x, y, r - 2, '#8c5a3a'); disc(g, x - 1, y - 1, r * 0.72, '#a06b45')
      g.fillStyle = '#8c5a3a'
      for (let k = 0; k < 3; k++) for (let a = 0; a < 6.28; a += 0.12) g.fillRect(Math.round(x + Math.cos(a) * r * (0.2 + k * 0.17)), Math.round(y + Math.sin(a) * r * (0.2 + k * 0.17)), 1, 1)
    }
  }

  // ---- hands
  pointer(type: 'move' | 'down' | 'up' | 'leave', x: number, y: number, touch: boolean) {
    if (this.up) return
    const m = { x: x / PIXEL, y: y / PIXEL }, p = this.back(m.x, m.y)
    if (type === 'leave') { this.mouse = null; return }
    this.mouse = touch && type === 'up' ? null : m
    if (type === 'down') {
      if (Math.hypot(p.x - HOME.x, p.y - HOME.y) < 0.14) this.drawn = [HOME, p]
      else if (!this.under(m.x, m.y)) this.say(WHY.home)
    } else if (type === 'move') {
      const l = this.drawn[this.drawn.length - 1]
      if (l && Math.hypot(p.x - l.x, p.y - l.y) > 0.02) this.drawn.push(p)
    } else if (this.drawn.length) {
      const got = this.drawn.length > 2 ? lay(this.s, this.drawn) : 'crumb'
      this.drawn = []
      if (got === 'ok') this.sound('trail'); else this.say(WHY[got])
    }
  }
  key() { if (!this.up) scout(this.s) }
  spot(id: string): Spot | null {
    if (id !== 'halve') return null
    const [x, y] = this.at(HOME)
    return this.side ? { x: (x + 6) * PIXEL, y: (y - 14) * PIXEL, dx: 0, dy: -1 } : { x: (x + 14) * PIXEL, y: (y + 6) * PIXEL, dx: 1, dy: 0 }
  }
  private under(x: number, y: number): Crumb | Trail | null {
    for (const c of this.s.crumbs) { const [u, v] = this.at(c); if (Math.hypot(u - x, v - y) < 10) return c }
    for (const t of this.s.trails) for (let k = 0.08; k < 1; k += 0.06) { const [u, v] = this.at(along(t, k)); if (Math.hypot(u - x, v - y) < 7) return t }
    return null
  }
  look() {
    const { mouse: m, s } = this
    if (!m || this.drawn.length || this.up) return null
    const it = this.under(m.x, m.y)
    if (!it) return null
    const rows: Row[] = 'way' in it ? ['Trail', ['Trodden', `${Math.round(it.worn * 100)}%`], 'The more it is walked, the faster it gets.']
      : [it.big ? 'A large crumb' : 'A crumb', ['Left', fmt(Math.ceil(it.left))], ...(s.trails.some((t) => t.crumb === it.id) ? [] : ['Drag a trail here from the hole.'])]
    return { rows, x: m.x * PIXEL, y: (m.y - 8) * PIXEL }
  }
  bought(id: string) {
    const [x, y] = this.at(HOME)
    if (id === 'halve') { this.cut = 0.7; this.sound('cut') }
    return this.ripple(x, y)
  }

  // ---- the last night
  whereIs(i: number): [number, number] { return this.at({ x: BEDS[i][0], y: BEDS[i][1] }) }
  nodeAt(x: number, y: number) { return nearest(BEDS.length, 14, (i) => { const [u, v] = this.whereIs(i); return Math.hypot(u - x, v - y) }) }

  // ---- picture
  private dots(way: [number, number][], every: number, paint: (x: number, y: number, k: number) => void) {
    let left = 0, n = 0
    for (let i = 1; i < way.length; i++) {
      const [ax, ay] = way[i - 1], [bx, by] = way[i], d = Math.hypot(bx - ax, by - ay)
      for (; left < d; left += every) paint(ax + ((bx - ax) * left) / d, ay + ((by - ay) * left) / d, n++)
      left -= d
    }
  }
  private get grown() { return this.U * 0.115 * 1.16 ** this.s.halves }
  private foot(x: number, y: number, c: string, less = 0) { const r = this.grown; disc(this.ctx, x, y - r * 0.9, r - less, c); disc(this.ctx, x, y + r * 0.9, r * 0.8 - less, c); this.box(x - r * 0.8 + less, y - r * 0.9, r * 1.6 - less * 2, r * 1.8, c) }
  /** Someone in striped pyjamas. Only this much of them is ever seen. */
  private slipper(x: number, y: number) {
    const r = this.grown, leg = (w: number, from: number) => { for (let k = 0; y + r * from - k > -4; k++) this.box(x - (r * w) / 2, y + r * from - k, r * w, 1, Math.floor(k / 5) % 2 ? '#8fa6d8' : '#c9d6f2') }
    leg(1.24, 0.6); this.foot(x, y, '#5b2330'); this.foot(x, y, '#a83f4d', 2); leg(1.1, 0.5)
  }
  frame(dt: number) {
    const { s, ctx } = this
    if (!this.begin(dt)) return
    const { W, H, side } = this
    this.paintFloor(); ctx.drawImage(this.floor, 0, 0)
    const w = Math.max(4, Math.round(11 * 0.82 ** s.halves)), [hx, hy] = this.at(HOME), { clock } = this
    if (this.up) {
      BEDS.forEach((_, i) => { const out = this.up![i] < 1, [x, y] = this.whereIs(i), one = sheep(11, 3, out || Math.floor(clock * 2 + i) % 5 ? 0 : 1, i % 3 ? 'r' : 'l', false), img = out ? lying(one) : one; ctx.drawImage(img, Math.round(x - img.width / 2), Math.round(y - img.height + 4)) })
      return
    }
    if (this.print) { this.print.age += dt; ctx.globalAlpha = Math.max(0, 0.5 - this.print.age / 16); this.foot(this.print.x, this.print.y, '#1c1630'); ctx.globalAlpha = 1; if (this.print.age > 8) this.print = null }
    for (const t of s.trails) this.dots(t.way.map((p) => this.at(p)), 2, (x, y, k) => { if (t.worn < 0.5 && k % 2) return; const wide = 1 + Math.round(t.worn * 2); this.box(x - (wide >> 1), y - (wide >> 1), wide, wide, t.worn > 0.5 ? '#d8c49a' : '#b3a184') })
    const over = this.mouse && !this.drawn.length ? this.under(this.mouse.x, this.mouse.y) : null
    for (const c of s.crumbs) {
      const [x, y] = this.at(c), r = Math.max(2, (c.big ? 8 : 4.6) * 1.1 ** s.halves * Math.sqrt(c.left / c.full))
      disc(ctx, x + 1, y + 2, r, 'rgba(18,13,31,.5)'); disc(ctx, x, y, r, '#a8742f'); disc(ctx, x - 0.6, y - 0.8, r - 1, '#e0ac5a')
      for (let k = 0; k < r; k++) this.box(x + (hash(c.id, k) - 0.5) * r * 1.3, y + (hash(k, c.id) - 0.6) * r * 1.2, 1, 1, k % 2 ? '#f6d892' : '#b98038')
      // Somewhere to let go.
      if (this.drawn.length || over === c) this.ring(x, y, r + 4, clock)
    }
    const trails = new Map(s.trails.map((t) => [t.id, t])), team = has(s, 'haul')
    for (const [k, q] of s.walkers.entries()) {
      const t = trails.get(q.trail)
      if (!t) continue
      const [x, y] = this.at(along(t, q.at)), [nx] = this.at(along(t, Math.max(0, Math.min(1, q.at + (q.back ? -0.03 : 0.03))))), img = sheep(w, 3, Math.floor(clock * (7 + s.legs * 2) + k) % 2, nx < x ? 'l' : 'r', false), off = ((k % 3) - 1) * 1.5, u = x + (side ? 0 : off), v = y + (side ? off : 0) - (this.wave.hits(x, y) ? 3 : 0)
      ctx.drawImage(img, Math.round(u - img.width / 2), Math.round(v - img.height + 1))
      // The more they can carry, the larger the piece.
      if (q.load) { const z = Math.max(2, w * (0.3 + s.bags * 0.08) * (team && q.load > 1 ? 1.2 : 1)); this.box(u - z / 2, v - img.height + 1 - z * 0.7, z, z * 0.8, '#e0ac5a'); this.box(u - z / 2, v - img.height + 1 - z * 0.7, z, 1, '#f6d892') }
      if (s.legs && hash(k, Math.floor(clock * 6)) < s.legs * 0.09) this.box(u + (nx < x ? w / 2 : -w / 2), y, 1, 1, '#d8c49a')
    }
    // Home: full of eyes when it is full.
    const part = s.sheep / room(s)
    for (let k = 0; k < Math.min(9, Math.ceil(part * 9)); k++) { const x = hx + (side ? -8 + (k % 3) * 3 : -6 + (k % 5) * 3), y = hy + (side ? -6 + (k % 5) * 3 : -8 + (k % 3) * 3); if (hash(k, Math.floor(clock * 2)) > 0.08) { this.box(x, y, 1, 1, '#f7f4ea'); this.box(x + 2, y, 1, 1, '#f7f4ea') } }
    if (this.drawn.length || (s.trails.length < most(s) && !has(s, 'scouts') && s.crumbs.length > s.trails.length && Math.sin(clock * 4) > 0) || (part >= 1 && s.halves < LAST)) this.ring(hx, hy, 12, 0)
    if (this.drawn.length > 1) this.dots(this.drawn.map((p) => this.at(p)), 3, (x, y) => this.box(x, y, 2, 2, blocked(this.back(x, y)) ? '#ff6b5c' : '#ffd766'))
    if (s.wool > this.wool && this.pops.length < 14 && Math.random() < 0.5) this.pops.push({ n: Math.random() * 6, age: 0 })
    this.wool = s.wool
    for (const o of this.pops) { o.age += dt; ctx.globalAlpha = Math.max(0, 1 - o.age); this.box(hx + Math.sin(o.age * 9 + o.n) * 3, hy + o.age * (side ? 0 : 6) + 3, 2, 2, '#ffd766'); ctx.globalAlpha = 1 }
    this.pops = this.pops.filter((o) => o.age < 1)
    // First the shadow of the foot, then all of it, then up again.
    if (s.step) {
      const [x, y] = this.at(s.step), k = STEP - s.step.left, up = k < 0.35 ? (0.35 - k) * 260 : k > 1.7 ? (k - 1.7) ** 2 * 160 : 0
      if (!this.stepped && k > 0.3) { this.stepped = true; this.sound('foot') }
      ctx.globalAlpha = 0.5; this.foot(x + up * 0.05, y + 3, '#120d1f'); ctx.globalAlpha = 1
      this.slipper(x, y - up)
      if (k > 0.35 && k < 0.55 && !this.still) ctx.drawImage(this.canvas, 0, 0, W, H, 0, Math.round(Math.sin(k * 60) * 1.5), W, H)
      this.print = { x, y, age: 0 }
    } else this.stepped = false
    this.end()
  }
}
