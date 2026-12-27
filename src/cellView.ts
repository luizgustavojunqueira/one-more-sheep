import { fmt, hash, nearest, secs, share as percent, type Row } from './act.ts'
import { FIT, blacks, crowded, cut, each, fillsIn, fit as fits, ripe, ripeAt, split, type Cell, type Pen } from './cell.ts'
import { Board } from './board.ts'
import { disc, lying, make, sheep } from './sprites.ts'
import { PIXEL, type Spot, type View } from './view.ts'

/** Where the pens lie on the last night, when nobody moves any more. */
const RESTS = Array.from({ length: FIT[FIT.length - 1] }, (_, i) => { const row = Math.floor(i / 4); return [0.14 + (i % 4) * 0.24 + (row % 2 ? 0.03 : -0.03), 0.09 + row * 0.164] as [number, number] })

export class CellView extends Board implements View<Cell> {
  hint = 'Cut a full pen in two'
  private s!: Cell
  private say: (text: string) => void
  private sound: (what: 'good' | 'bad' | 'cut') => void
  private w = 0 // the field
  private h = 0
  private stroke: { x: number; y: number; age: number }[] | null = null
  private done = false // whether this stroke has cut one well
  private read = 0
  private trail: { x: number; y: number; age: number }[] = []
  private inside = new Map<number, { x: number; y: number }>()
  private flash: { x: number; y: number; r: number; age: number; good: boolean }[] = []
  private grass = document.createElement('canvas')
  private grassKey = ''

  constructor(canvas: HTMLCanvasElement, say: (text: string) => void, sound: (what: 'good' | 'bad' | 'cut') => void) { super(canvas); this.say = say; this.sound = sound }
  load(s: Cell) { this.s = s; this.stroke = null; this.trail = []; this.inside.clear(); this.mouse = null; this.flash = []; this.cut = 0 }

  protected measure() {
    const { W, H } = this
    // The field stretches to the window, but the pens stay round.
    this.w = Math.min(W - 6, H * 1.9); this.h = Math.min(H - 16, W * 1.55); this.s.wide = this.w / this.h
  }
  private at(p: { x: number; y: number }): [number, number] { return [(this.W - this.w) / 2 + p.x * this.w, (this.H - 8 - this.h) / 2 + p.y * this.h] }
  private r(p: Pen) { return ((0.5 * Math.sqrt(this.w * this.h)) / Math.sqrt(fits(this.s))) * 0.92 * Math.sqrt(Math.max(0.1, p.g)) }

  // ---- hands
  private slash(x: number, y: number) {
    const { s } = this, from = this.trail[this.trail.length - 1] ?? { x, y }, steps = Math.max(1, Math.ceil(Math.hypot(x - from.x, y - from.y)))
    for (let k = 1; k <= steps; k++) {
      const q = { x: from.x + ((x - from.x) * k) / steps, y: from.y + ((y - from.y) * k) / steps }
      for (const p of [...s.pens]) {
        const [u, v] = this.at(p), r = this.r(p), now = Math.hypot(q.x - u, q.y - v) < r, start = this.inside.get(p.id)
        if (now && !start) this.inside.set(p.id, q)
        else if (!now && start) { this.inside.delete(p.id); this.through(p, start, q, u, v, r) }
      }
    }
    this.trail.push({ x, y, age: 0 })
  }
  private through(p: Pen, a: { x: number; y: number }, b: { x: number; y: number }, u: number, v: number, r: number) {
    const angle = Math.atan2(b.y - a.y, b.x - a.x), off = ((a.x - u) * -Math.sin(angle) + (a.y - v) * Math.cos(angle)) / r
    if (Math.hypot(b.x - a.x, b.y - a.y) < r * 0.8) return
    // A stroke that has cut one well does no harm to a neighbour that is not ready.
    if (this.done && !ripe(this.s, p)) return
    if (crowded(this.s)) { this.say('The field has no room for more pens'); return }
    const got = cut(this.s, p.id, angle, off)
    if (!got) return
    // Those just made are not cut again by the same stroke.
    for (const q of this.s.pens.slice(-3)) this.inside.delete(q.id)
    this.flash.push({ x: u, y: v, r, age: 0, good: got === 'good' })
    this.sound(got); if (got === 'good') this.done = true
    if (got === 'bad') this.say('One half has no black sheep, and nobody there knows what to do')
  }
  pointer(type: 'move' | 'down' | 'up' | 'leave', x: number, y: number, touch: boolean) {
    if (this.up) return
    const m = { x: x / PIXEL, y: y / PIXEL }
    if (type === 'leave') { if (!touch) this.mouse = null; return }
    this.mouse = m; this.read = touch ? 3 : 0
    if (type === 'down') { this.stroke = []; this.done = false; this.trail = [{ ...m, age: 0 }]; this.inside.clear() }
    else if (this.stroke) { this.slash(m.x, m.y); if (type === 'up') { this.stroke = null; this.inside.clear() } }
  }
  key() { if (!this.up) { const p = this.s.pens.find((p) => ripe(this.s, p)); if (!p || crowded(this.s)) return; const [x, y] = this.at(p), r = this.r(p); if (split(this.s)) { this.flash.push({ x, y, r, age: 0, good: true }); this.sound('good') } } }
  spot(id: string): Spot | null { return id === 'halve' ? { x: (this.W - 6) * PIXEL, y: 24, dx: -1, dy: 1 } : null }
  private penAt(x: number, y: number) { return this.s.pens.find((p) => { const [u, v] = this.at(p); return Math.hypot(u - x, v - y) < this.r(p) }) }
  look() {
    const { mouse: m, s } = this
    if (!m || this.stroke || this.up) return null
    const p = this.penAt(m.x, m.y)
    if (!p) return null
    const rows: Row[] = ['Pen', ['How full', percent(Math.floor(p.g * 100))], ['Sheep', fmt(p.g * each(s))], ...(p.pale ? [['A black sheep comes in', secs(p.pale)] as Row] : ripe(s, p) ? [crowded(s) ? 'There is no room for another pen.' : 'Two black sheep. Cut between them.'] : [['Second black sheep in', secs((2 * Math.max(0, ripeAt(s) - p.g)) * fillsIn(s))] as Row])]
    return { rows, x: m.x * PIXEL, y: (this.at(p)[1] - this.r(p) - 3) * PIXEL }
  }
  bought(id: string) {
    if (id === 'halve') { this.cut = 0.7; this.sound('cut') }
    return this.ripple(this.W / 2, this.H / 2)
  }

  // ---- the last night
  whereIs(i: number): [number, number] { const [x, y] = RESTS[i]; return this.at(this.w > this.h ? { x: y, y: x } : { x, y }) }
  nodeAt(x: number, y: number) { return nearest(RESTS.length, 16, (i) => { const [u, v] = this.whereIs(i); return Math.hypot(u - x, v - y) }) }

  // ---- picture
  private paintGrass() {
    const { W, H, s } = this, key = [W, H, s.deep].join()
    if (key === this.grassKey) return
    this.grassKey = key; this.grass.width = W; this.grass.height = H
    const g = this.grass.getContext('2d')!, img = g.createImageData(W, H), px = new Uint32Array(img.data.buffer), tones = [[0xff4a3a1c, 0xff54421f, 0xff423318], [0xff4a2c33, 0xff55333a, 0xff40262d], [0xff33244c, 0xff3c2a58, 0xff2b1e40], [0xff2a2036, 0xff33273f, 0xff231a2d]][s.deep]
    for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o++) { const ring = Math.sin(Math.hypot(x - W * 0.3, y - H * 0.4) * 0.16) + Math.sin(Math.hypot(x - W * 0.8, y - H * 0.75) * 0.13), n = hash(x, y); px[o] = n > 0.985 ? tones[1] + 0x00101010 : ring > 0.9 ? tones[1] : ring < -0.9 ? tones[2] : tones[0] }
    g.putImageData(img, 0, 0)
  }
  private ring(x: number, y: number, r: number, wobble: number, paint: (x: number, y: number, k: number) => void) { const n = Math.max(10, Math.round(r * 4.4)); for (let k = 0; k < n; k++) { const a = (k / n) * 6.2832, q = r + Math.sin(a * 3 + wobble) * 0.7; paint(x + Math.cos(a) * q, y + Math.sin(a) * q, k) } }
  private pen(p: Pen, x: number, y: number, r: number, awake = 1) {
    const { ctx, clock, s } = this, ready = ripe(s, p) && !this.up, out = awake < 1, wob = clock * 1.5 + p.id, grass = out ? '#35523f' : p.pale ? '#6d7488' : ready ? '#6a9a50' : '#4f7a45', { still } = this
    const R = Math.round(r), field = make(`pen ${R}${grass}`, R * 2 + 1, R * 2 + 1, (g) => disc(g, R, R, R, grass)), n0 = Math.max(10, Math.round(r * 4.4))
    ctx.drawImage(field, Math.round(x - field.width / 2), Math.round(y - field.height / 2))
    // One color at a time, which is much quicker than going back and forth.
    for (const post of [false, true]) { ctx.fillStyle = post ? '#f0dcb8' : '#c9a878'; const size = post ? 2 : 1; for (let k = 0; k < n0; k += post ? 4 : 1) { if (!post && k % 4 === 0) continue; const a = (k / n0) * 6.2832, q = r + (still ? 0 : Math.sin(a * 3 + wob) * 0.7); ctx.fillRect(Math.round(x + Math.cos(a) * q), Math.round(y + Math.sin(a) * q), size, size) } }
    // White sheep all over, more of them the fuller it is.
    const w = Math.max(5, Math.round(Math.min(10, r * 0.42))), n = Math.round(Math.min(16, (r * r) / (w * w * 0.62)))
    for (let k = 0; k < n; k++) { const a = k * 2.39996 + p.id, d = Math.sqrt((k + 0.7) / Math.max(n, 1)) * (r - w * 0.65), u = x + Math.cos(a) * d + (still || out ? 0 : Math.sin(clock * 1.1 + k + p.id)), v = y + Math.sin(a) * d * 0.95, one = sheep(w, p.pale ? 1 : 3, p.pale || out ? 0 : Math.floor(clock * 3 + k) % 2, k % 2 ? 'l' : 'r', false), img = out ? lying(one) : one; ctx.drawImage(img, Math.round(u - w / 2), Math.round(v - img.height / 2) - (this.wave.hits(u, v) ? 3 : 0)) }
    if (this.up) return
    const big = Math.max(7, Math.round(r * 0.6)), two = blacks(s, p)
    // The line to cut along, between the two of them.
    if (ready && !crowded(s)) for (let k = -r + 1; k < r; k += 3) this.box(x - Math.sin(p.axis) * k, y + Math.cos(p.axis) * k, 2, 2, Math.floor(clock * 3) % 2 ? '#ffd766' : '#f7f4ea')
    for (const [a, b] of two) { const img = sheep(big, 3, 0, 'f', true); ctx.drawImage(img, Math.round(x + a * r - img.width / 2), Math.round(y + b * r - img.height / 2)) }
  }
  frame(dt: number) {
    const { s, ctx } = this
    if (!this.begin(dt)) return
    if (this.read > 0 && (this.read -= dt) <= 0) this.mouse = null
    this.paintGrass(); ctx.drawImage(this.grass, 0, 0)
    if (this.up) {
      const r = ((0.5 * Math.sqrt(this.w * this.h)) / Math.sqrt(RESTS.length)) * 0.85
      RESTS.forEach((_, i) => { const [x, y] = this.whereIs(i); this.pen({ id: i, x: 0, y: 0, g: 1, axis: 0, pale: 0 }, x, y, r, Math.max(0, this.up![i])) })
      return
    }
    for (const p of s.pens) { const [x, y] = this.at(p); this.pen(p, x, y, this.r(p)) }
    for (const o of this.flash) {
      o.age += dt; ctx.globalAlpha = Math.max(0, 1 - o.age * 1.4)
      // For a moment the two halves share one face.
      if (o.good) for (const e of [-1, 1]) { const x = o.x + e * (4 + o.age * 10); this.box(x - 2, o.y - 2, 4, 4, '#f7f4ea'); this.box(x - 1, o.y - 1, 2, 2, '#1b1820') }
      this.ring(o.x, o.y, o.r + o.age * 14, 0, (u, v, k) => { if (k % 3 === 0) this.box(u, v, 1, 1, o.good ? '#ffd766' : '#9aa3b5') })
      ctx.globalAlpha = 1
    }
    this.flash = this.flash.filter((o) => o.age < 0.7)
    for (const q of this.trail) q.age += dt
    if (!this.stroke) this.trail = this.trail.filter((q) => q.age < 0.25); else while (this.trail.length > 1 && this.trail[0].age > 0.25) this.trail.shift()
    for (let i = 1; i < this.trail.length; i++) { const a = this.trail[i - 1], b = this.trail[i], d = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)); for (let k = 0; k < d; k++) this.box(a.x + ((b.x - a.x) * k) / d, a.y + ((b.y - a.y) * k) / d, b.age < 0.1 ? 2 : 1, b.age < 0.1 ? 2 : 1, '#f7f4ea') }
    this.end()
  }
}
