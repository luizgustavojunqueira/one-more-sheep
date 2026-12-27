import { hash, nearest, share as percent, type Row } from './act.ts'
import { DEPTH, N, PENS, cap, env, filled, full, share, shoo, slide, search, watched, wave, type Slits } from './slits.ts'
import { Board } from './board.ts'
import { lying, sheep } from './sprites.ts'
import { PIXEL, type Spot, type View } from './view.ts'

const COLORS = [[23, 18, 44], [38, 31, 66], [58, 49, 96], [86, 74, 134], [124, 110, 178], [168, 154, 220], [212, 203, 248]].map(([r, g, b]) => (0xff000000 | (b << 16) | (g << 8) | r) >>> 0)
interface Shot { at: number; age: number; full: boolean; from: number }

export class SlitsView extends Board implements View<Slits> {
  hint = 'Move the gaps'
  private s!: Slits
  private sound: (what: 'eye' | 'shut' | 'cut') => void
  private fy = 0 // the fence
  private py = 0 // the pens
  private shots: Shot[] = []
  private outs: { x: number; vx: number; age: number }[] = []
  private pops: { x: number; age: number }[] = []
  private field = document.createElement('canvas')
  private image = new ImageData(1, 1)
  private key_ = ''
  private amp = new Float32Array(0)
  private phase = new Float32Array(0)
  private lift = new Float32Array(0) // how much brighter a crest makes it
  /** What one gap adds at every distance from it, in two parts. It only changes with the size of the window and of the sheep. */
  private one = { key: '', re: new Float32Array(0), im: new Float32Array(0) }
  private grab = -1
  private off = 0
  private shut = 9
  private open = false

  constructor(canvas: HTMLCanvasElement, sound: (what: 'eye' | 'shut' | 'cut') => void) { super(canvas); this.sound = sound }
  load(s: Slits) { this.s = s; s.held = false; this.shots = []; this.outs = []; this.pops = []; this.grab = -1; this.mouse = null; this.key_ = ''; this.open = watched(s); this.cut = 0 }

  private X(u: number) { return this.W / 2 + u * (this.W / 2 - 4) }
  private U(x: number) { return (x - this.W / 2) / (this.W / 2 - 4) }
  private get tall() { return Math.min(38, this.py * 0.45) }
  private get size() { return Math.max(5, Math.round(15 * 0.84 ** this.s.halves)) }
  protected measure() {
    const { W, H } = this
    this.fy = Math.round(H * 0.76); this.py = Math.round(H * (W < 200 ? 0.36 : 0.34))
  }
  private get eyeAt() { return { x: this.W / 2, y: (this.py - this.tall - 10) / 2 + 2, r: Math.max(12, Math.min(30, (this.py - this.tall - 12) * 0.9)) } }

  // ---- hands
  private near(x: number, y: number) { return y < this.fy - 45 ? -1 : nearest(this.s.gaps.length, 26, (i) => Math.abs(this.X(this.s.gaps[i]) - x)) }
  private onEye(x: number, y: number) { const e = this.eyeAt; return watched(this.s) && Math.hypot(x - e.x, y - e.y) < e.r + 5 }
  private pen(x: number, y: number) { const i = Math.floor((x - 4) / ((this.W - 8) / PENS)); return y > this.py - this.tall - 9 && y < this.py + 5 && i >= 0 && i < PENS ? i : -1 }
  pointer(type: 'move' | 'down' | 'up' | 'leave', x: number, y: number, touch: boolean) {
    if (this.up) return
    const m = { x: x / PIXEL, y: y / PIXEL }, { s } = this
    if (type === 'leave') { if (this.grab < 0) this.mouse = null; return }
    this.mouse = touch && type === 'up' ? null : m
    if (type === 'down') {
      if (this.onEye(m.x, m.y)) { shoo(s); this.shut = 0; this.sound('shut'); return }
      this.grab = this.near(m.x, m.y)
      if (this.grab >= 0) { s.held = true; this.off = s.gaps[this.grab] - this.U(m.x) }
    } else if (type === 'move' && this.grab >= 0) slide(s, this.grab, this.U(m.x) + this.off)
    else if (type === 'up') { this.grab = -1; s.held = false }
    this.canvas.style.cursor = this.grab >= 0 || this.near(m.x, m.y) >= 0 ? 'ew-resize' : this.onEye(m.x, m.y) ? 'pointer' : ''
  }
  key() { const { s } = this; if (this.up) return; if (shoo(s)) { this.shut = 0; return } if (s.held) return; const at = search(s, 12); if (at) { s.aim = null; s.gaps = at } }
  spot(id: string): Spot | null { return id === 'halve' ? { x: (this.W - 6) * PIXEL, y: (this.fy - 12) * PIXEL, dx: -1, dy: -1 } : null }
  look() {
    const { mouse: m, s } = this
    if (!m || this.grab >= 0 || this.up) return null
    const i = this.pen(m.x, m.y)
    if (i < 0) return null
    const rows: Row[] = ['Pen', ['How full', percent(Math.floor((100 * s.pens[i]) / cap(s)))], ['Land here', percent(100 * share(s)[i])], ...(filled(s, i) ? ['No room. Move the light somewhere else.'] : [])]
    return { rows, x: m.x * PIXEL, y: (this.py - this.tall - 4) * PIXEL }
  }
  bought(id: string) {
    const x = id === 'focus' ? this.W / 2 : this.X(this.s.gaps[0]), y = id === 'focus' ? this.py - 10 : this.fy
    if (id === 'halve') { this.cut = 0.7; this.sound('cut') }
    return this.ripple(x, y)
  }
  ticked(out: number[]) { for (let i = 0; i < out.length && this.shots.length < 26; i += 2) if (Math.random() < 0.6) this.shots.push({ at: out[i], age: -Math.random() * 0.05, full: !!out[i + 1], from: (Math.random() - 0.5) * 1.6 }) }

  // ---- the last night
  whereIs(i: number): [number, number] { return [4 + ((i + 0.5) * (this.W - 8)) / PENS, this.py - this.tall / 2] }
  nodeAt(x: number, y: number) { return y > this.py - this.tall - 12 && y < this.py + 14 ? Math.max(0, Math.min(PENS - 1, Math.floor((x - 4) / ((this.W - 8) / PENS)))) : -1 }

  // ---- picture
  private paintLight() {
    const { s, W, fy, py, field } = this, seen = watched(s), { still } = this, key = [W, fy, py, s.halves, seen, still, ...s.gaps.map((g) => g.toFixed(3))].join()
    const changed = key !== this.key_
    if (changed) {
      this.key_ = key
      const w = W >> 1, h = (fy - py) >> 1
      if (field.width !== w || field.height !== h) { field.width = w; field.height = h; this.image = new ImageData(w, h); this.amp = new Float32Array(w * h); this.phase = new Float32Array(w * h); this.lift = new Float32Array(w * h) }
      const k = 6.2832 / wave(s), n = s.gaps.length, wide = w * 2 + 1, { one } = this, step = this.U(2) - this.U(0), at = s.gaps.map((g) => Math.round((this.X(g) - 1) / 2))
      if (one.key !== `${w},${h},${s.halves}`) {
        one.key = `${w},${h},${s.halves}`; one.re = new Float32Array(wide * h); one.im = new Float32Array(wide * h)
        for (let y = 0; y < h; y++) for (let x = 0; x < wide; x++) { const u = (x - w) * step, d = ((h - y) / h) * DEPTH, r = Math.hypot(u, d), a = env(0, u, d); one.re[y * wide + x] = a * Math.cos(k * r); one.im[y * wide + x] = a * Math.sin(k * r) }
      }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const u = this.U(x * 2 + 1), d = ((h - y) / h) * DEPTH, o = y * w + x
        let re = 0, im = 0, sum = 0
        if (seen) { for (const g of s.gaps) sum += Math.exp(-(((u - g * (1 + (0.7 * d) / DEPTH)) / (0.03 + (0.13 * d) / DEPTH)) ** 2)) } else for (let i = 0; i < n; i++) { const from = y * wide + x - at[i] + w; re += one.re[from]; im += one.im[from] }
        const v = seen ? Math.min(1, sum) * 0.8 : (re * re + im * im) / (n * n)
        this.amp[o] = v ** 0.7 * 0.85 * 7; this.phase[o] = Math.atan2(im, re) + 6.2832; this.lift[o] = seen ? 0 : 0.3 * Math.sqrt(this.amp[o])
      }
    }
    // While somebody watches, or with less movement, the picture stands still.
    if (changed || !(seen || still)) {
      const { amp, phase, lift, image } = this, px = new Uint32Array(image.data.buffer), t = still ? 0 : (this.clock * 5) % 6.2832
      // Ripples run outward through the bright parts.
      for (let o = 0; o < px.length; o++) { let at = phase[o] - t; if (at >= 6.2832) at -= 6.2832; px[o] = COLORS[Math.min(6, Math.floor(at > 2.44 && at < 3.84 ? amp[o] + lift[o] : amp[o]))] }
      field.getContext('2d')!.putImageData(image, 0, 0)
    }
    this.ctx.drawImage(field, 0, py, W, fy - py)
  }
  frame(dt: number) {
    const { clock } = this
    if (!this.begin(dt)) return
    const { W, H, s, ctx, fy, py, size } = this
    ctx.imageSmoothingEnabled = false
    this.box(0, 0, W, H, '#171230')
    for (let k = 0; k < 60; k++) this.box((k * 97.3) % W, (k * 41.7) % Math.max(1, py - 20), 1, 1, k % 3 ? '#4b4278' : '#cfc6ff')
    if (watched(s) !== this.open) { this.open = watched(s); if (!this.up) { if (this.open) this.sound('eye'); else this.shut = 0 } }
    if (this.up) this.box(0, py, W, fy - py, '#1f1a3a'); else this.paintLight()
    const pw = (W - 8) / PENS, ph = this.tall, odds = share(s), all = full(s)
    for (let i = 0; i < PENS; i++) {
      const x = 4 + i * pw, k = Math.min(1, s.pens[i] / cap(s)), done = filled(s, i), top = py - ph, out = !!this.up && this.up[i] < 1
      this.box(x + 1, top, pw - 2, ph, done && !out ? '#4d6b3c' : '#35523a')
      const small = Math.max(4, Math.round(Math.min(pw / 3.2, size * 0.7))), cols = Math.max(1, Math.floor((pw - 3) / small)), rows = Math.max(1, Math.floor((ph - 4) / (small * 0.72))), n = Math.ceil(k * cols * rows - 0.01)
      for (let m = 0; m < n; m++) { const one = sheep(small, 3, 0, (m * 7 + i) % 3 ? 'r' : 'l', false), img = out ? lying(one) : one, sx = x + 2 + (m % cols) * small, sy = py - 2 - small * 0.62 - Math.floor(m / cols) * small * 0.72; ctx.drawImage(img, Math.round(sx), Math.round(sy) - (this.wave.hits(sx, sy) ? 3 : 0)) }
      this.box(x, top, 1, ph + 1, '#8c6a4f'); this.box(x + pw - 1, top, 1, ph + 1, '#8c6a4f'); this.box(x, top, pw, 1, '#8c6a4f')
      if (this.up) continue
      if (done) { const hop = all ? Math.abs(Math.sin(clock * 5 + i)) * 3 : 0; this.box(x + pw / 2, top - 8 - hop, 1, 8, '#f7f4ea'); this.box(x + pw / 2 + 1, top - 8 - hop, 4, 3, '#f7c531') }
      // How much of the light falls here.
      this.box(x + 2, py + 1, pw - 4, 2, '#2a2536'); this.box(x + 2, py + 1, (pw - 4) * Math.min(1, odds[i] * 2.5), 2, done ? '#8a8399' : '#f7c531')
    }
    if (this.up) { this.box(0, fy, W, H - fy, '#1b2340'); return }
    // The flock, waiting behind the fence.
    const herd = Math.round(Math.min(150, (W * (H - fy)) / (size * size * 1.5)))
    for (let k = 0; k < herd; k++) {
      const u = hash(k, 1) * 2.1 - 1.05, r = (k + hash(k, 2) * 0.8) / herd, x = this.X(u) + Math.sin(clock * 0.8 + k) * 2, y = fy + 9 + r * (H - fy - 6), img = sheep(size, 3, Math.floor(clock * 4 + k) % 2, u < 0 ? 'r' : 'l', false)
      ctx.drawImage(img, Math.round(x - size / 2), Math.round(y - img.height / 2) - (this.wave.hits(x, y) ? 3 : 0))
    }
    // The fence and its gaps.
    const half = Math.max(5, size * 0.7), post = (x: number) => this.box(x, fy - 5, 2, 10, '#8c6a4f')
    let from = 0
    for (const g of [...s.gaps].sort((a, b) => a - b).concat(9)) { const l = Math.min(W, this.X(g) - half); if (l > from) { this.box(from, fy - 3, l - from, 2, '#6e4f3c'); this.box(from, fy + 1, l - from, 2, '#6e4f3c'); for (let x = from; x < l; x += 9) post(x); post(l - 2) } from = this.X(g) + half }
    const hover = this.mouse ? this.near(this.mouse.x, this.mouse.y) : -1
    s.gaps.forEach((g, i) => {
      const x = this.X(g), hot = i === this.grab || (hover === i && this.grab < 0), a = hot ? '#ffd766' : '#f7f4ea'
      for (const e of [-half - 2, half - 1]) this.box(x + e, fy - 8, 3, 15, hot ? '#ffd766' : '#c98f4e')
      for (let k = 0; k < 3; k++) { this.box(x - 5 - k, fy + 8 + k, 1, 5 - k * 2, a); this.box(x + 5 + k, fy + 8 + k, 1, 5 - k * 2, a) }
      this.box(x - 4, fy + 10, 9, 1, a)
    })
    // One sheep, through every gap at once, and one again where it lands.
    for (const q of this.shots) {
      q.age += dt
      const u = ((q.at + 0.5) / N) * 2 - 1, k = q.age / 1.5
      if (k < 0) continue
      const only = watched(s) ? s.gaps.reduce((b, g) => (Math.abs(g * 1.7 - u) < Math.abs(b * 1.7 - u) ? g : b)) : null
      const draw = (x: number, y: number, alpha: number) => { const img = sheep(size, 3, Math.floor(q.age * 9) % 2, u > x ? 'r' : 'l', false); ctx.globalAlpha = alpha; ctx.drawImage(img, Math.round(this.X(x) - size / 2), Math.round(y - img.height / 2)); ctx.globalAlpha = 1 }
      for (const g of only === null ? s.gaps : [only]) {
        if (k < 0.25) { const f = k / 0.25; draw(q.from + (g - q.from) * f, fy + 26 - 26 * f, only !== null ? 1 : 0.65) }
        else { const f = Math.min(1, (k - 0.25) / 0.75); draw(g + (u - g) * f, fy + (py - fy) * f - Math.sin(f * Math.PI) * 5, only !== null ? 1 : 0.5 + f * 0.5) }
      }
      if (k >= 1) { if (q.full) this.outs.push({ x: this.X(u), vx: (Math.random() - 0.5) * 50, age: 0 }); else this.pops.push({ x: this.X(u), age: 0 }) }
    }
    this.shots = this.shots.filter((q) => q.age < 1.5)
    for (const o of this.outs) { o.age += dt; ctx.globalAlpha = Math.max(0, 1 - o.age); const img = sheep(size, 3, 0, o.vx > 0 ? 'r' : 'l', false); ctx.drawImage(img, Math.round(o.x + o.vx * o.age - size / 2), Math.round(py - 14 * Math.sin(Math.min(1, o.age * 1.6) * Math.PI) + o.age * 14)); ctx.globalAlpha = 1 }
    this.outs = this.outs.filter((o) => o.age < 1)
    for (const o of this.pops) { o.age += dt; ctx.globalAlpha = Math.max(0, 1 - o.age * 2.5); for (let k = 0; k < 5; k++) this.box(o.x + Math.cos(k * 1.26) * o.age * 26, py - 4 + Math.sin(k * 1.26) * o.age * 18, 1, 1, '#ffd766'); ctx.globalAlpha = 1 }
    this.pops = this.pops.filter((o) => o.age < 0.4)
    this.paintEye(dt)
    this.end()
  }
  /** Somebody looks, and it all turns ordinary. */
  private paintEye(dt: number) {
    const { s } = this, lid = watched(s) ? Math.min(1, s.eye * 3) : Math.max(0, 1 - this.shut * 4)
    this.shut += dt
    if (lid <= 0) return
    const { x: cx, y: cy, r: rx } = this.eyeAt, ry = rx * 0.5 * lid, look = this.X(s.gaps[Math.floor(this.clock) % s.gaps.length]) < cx ? -1 : 1, ir = Math.min(ry, rx * 0.3)
    for (let y = -Math.ceil(ry); y <= ry; y++) { const w = rx * Math.sqrt(Math.max(0, 1 - (y / Math.max(ry, 0.1)) ** 2)); this.box(cx - w, cy + y, w * 2, 1, '#f7f4ea') }
    for (let y = -Math.ceil(ir); y <= ir; y++) { const w = Math.sqrt(Math.max(0, ir * ir - y * y)); this.box(cx + look * rx * 0.3 - w, cy + y, w * 2, 1, '#6b4fa8'); if (Math.abs(y) < ir * 0.5) { const v = Math.sqrt(ir * ir * 0.25 - y * y); this.box(cx + look * rx * 0.3 - v, cy + y, v * 2, 1, '#171230') } }
  }
}
