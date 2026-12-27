import { fmt, hash, nearest, share as percent, type Row } from './act.ts'
import { GATES, HEAD, PARTS, TALL, MANY, aim, all, batch, cap, filled, leads, shoo, spot, turn, type Body } from './body.ts'
import { Board } from './board.ts'
import { disc, dog, lying, sheep } from './sprites.ts'
import { PIXEL, type Spot, type View } from './view.ts'

/** The outline of someone lying down, as thick lines: from, to and half as wide. The face is never seen. */
const SHAPE = [[0.52, 0.1, 0.52, 0.12, 0.2], [0.5, 0.26, 0.5, 0.36, 0.1], [0.3, 0.38, 0.7, 0.38, 0.13], [0.5, 0.42, 0.5, 0.7, 0.25], [0.24, 0.38, 0.07, 0.72, 0.08], [0.76, 0.38, 0.92, 0.66, 0.09], [0.4, 0.8, 0.33, 1.18, 0.11], [0.6, 0.8, 0.69, 1.18, 0.11]]
/** Each part as a few discs: how far from its middle, and how large, against its own size. */
const LOOKS: Record<string, [string, [number, number, number][]]> = {
  brain: ['#d98aa0', [[-0.45, 0, 0.62], [0.45, 0, 0.62], [0, -0.35, 0.6], [0, 0.35, 0.5]]], ear: ['#e6b28c', [[0, -0.3, 0.75], [-0.1, 0.4, 0.55]]],
  lungs: ['#c9788e', [[-0.5, 0.2, 0.55], [-0.45, -0.4, 0.4], [0.5, 0.2, 0.55], [0.45, -0.4, 0.4]]], hand: ['#e6b28c', [[0, 0.1, 0.7], [-0.6, -0.4, 0.28], [-0.2, -0.75, 0.28], [0.25, -0.7, 0.28], [0.65, -0.3, 0.28]]],
  liver: ['#8c4434', [[-0.4, 0, 0.6], [0.2, 0.05, 0.55], [0.65, -0.05, 0.38]]], stomach: ['#c98f5a', [[-0.2, -0.3, 0.6], [0.05, 0.25, 0.65], [0.6, 0.35, 0.35]]],
  left: ['#e6b28c', [[0, -0.3, 0.55], [-0.1, 0.35, 0.65]]], right: ['#e6b28c', [[0, -0.3, 0.55], [0.1, 0.35, 0.65]]],
}

export class BodyView extends Board implements View<Body> {
  hint = 'Send the flock to the next part'
  private s!: Body
  private say: (text: string) => void
  private sound: (what: 'gate' | 'dog' | 'cut' | 'full' | 'beat') => void
  private U = 1
  private ox = 0
  private oy = 0
  private side = false // on a wide window whoever it is lies on their side
  private ground = document.createElement('canvas')
  private groundKey = ''
  private shapes = new Map<string, HTMLCanvasElement>()
  private read = 0 // seconds left to read about what was tapped
  private was: boolean[] = []
  private pops: { i: number; age: number }[] = []
  private cough = 0
  private beats = 0

  constructor(canvas: HTMLCanvasElement, say: (text: string) => void, sound: (what: 'gate' | 'dog' | 'cut' | 'full' | 'beat') => void) { super(canvas); this.say = say; this.sound = sound }
  load(s: Body) { this.s = s; this.mouse = null; this.pops = []; this.cut = this.cough = 0; this.was = PARTS.map((_, i) => filled(s, i)); this.beats = s.beats }

  private at(x: number, y: number): [number, number] { const { U, ox, oy } = this; return this.side ? [ox + y * U, oy + (1 - x) * U] : [ox + x * U, oy + y * U] }
  private node(n: number) { const [x, y] = spot(n); return this.at(x, y) }
  private r(i: number) { return this.U * 0.082 * Math.sqrt(PARTS[i].big) }
  protected measure() {
    const { W, H } = this
    this.side = W > H
    this.U = this.side ? Math.min(H - 6, (W - 8) / (TALL + HEAD)) : Math.min(W, (H - 14) / (TALL + HEAD))
    this.ox = this.side ? (W - this.U * (TALL - HEAD)) / 2 : (W - this.U) / 2
    this.oy = this.side ? (H - this.U) / 2 : (H - 8 - this.U * (TALL - HEAD)) / 2
  }
  private paintGround() {
    const { W, H, U, ground } = this, key = [W, H].join()
    if (key === this.groundKey) return
    this.groundKey = key; this.shapes.clear(); ground.width = W; ground.height = H
    const g = ground.getContext('2d')!, img = g.createImageData(W, H), px = new Uint32Array(img.data.buffer)
    const lines = SHAPE.map(([a, b, c, d, r]) => [...this.at(a, b), ...this.at(c, d), r * U])
    for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o++) {
      let near = 99
      for (const [ax, ay, bx, by, r] of lines) { const vx = bx - ax, vy = by - ay, k = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1))); near = Math.min(near, Math.hypot(x - ax - vx * k, y - ay - vy * k) - r) }
      const n = hash(x, y)
      // Striped pyjamas at the edge, and warm dark inside. Around them, the blanket.
      px[o] = near > 0 ? (Math.floor((x + y) / 9) % 2 ? 0xff33222b : 0xff2d1e26) : near > -2 ? 0xffd8a68f : near > -4 ? 0xff5b3a6e : n > 0.96 ? 0xff40285e : n < 0.05 ? 0xff2a1a42 : 0xff331f4e
    }
    g.putImageData(img, 0, 0)
  }
  /** One part, filled from below with as many as are in there. */
  private part(i: number, level: number, out = false) {
    const key = `${i},${level},${out}`
    let c = this.shapes.get(key)
    if (c) return c
    const r = this.r(i), size = Math.ceil(r * 2.5), [color, discs] = LOOKS[PARTS[i].id], mid = size / 2
    c = document.createElement('canvas'); c.width = c.height = size
    const g = c.getContext('2d')!, blob = (grow: number, fill: string) => { for (const [x, y, k] of discs) disc(g, mid + x * r, mid + y * r, k * r * 0.95 + grow, fill) }
    blob(1, '#2a1520'); blob(0, color)
    g.globalCompositeOperation = 'source-atop'
    g.fillStyle = 'rgba(30,12,30,.3)'; g.fillRect(0, 0, size, size)
    for (let y = size - 2, row = 0; y > size - 2 - (level / 12) * (size - 2); y -= 4, row++) for (let x = row % 2 ? -3 : 0; x < size; x += 6) { const one = sheep(7, 3, 0, (x + row) % 4 ? 'r' : 'l', false); g.drawImage(out ? lying(one) : one, x, y - 4) }
    // Full or not, it keeps some of its own color.
    g.globalAlpha = 0.3; g.fillStyle = color; g.fillRect(0, 0, size, size)
    this.shapes.set(key, c)
    return c
  }

  // ---- hands
  private partAt(x: number, y: number) { return nearest(PARTS.length, 1.35, (i) => { const [u, v] = this.node(i + 7); return Math.hypot(u - x, v - y) / this.r(i) }) }
  /** A finger is less exact than a mouse. With both sides open the heart has nothing to turn. */
  private gateAt(x: number, y: number, touch = false) { return nearest(GATES.length, touch ? 15 : 9, (i) => { if (!i && this.s.upgrades.includes('both')) return Infinity; const [u, v] = this.node(i); return Math.hypot(u - x, v - y) }) }
  private get dogAt(): [number, number] | null { const { dog: d } = this.s; if (!d) return null; const a = this.node((d.at - 1) >> 1), b = this.node(d.at); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }
  pointer(type: 'move' | 'down' | 'up' | 'leave', x: number, y: number, touch: boolean) {
    if (this.up) return
    const m = { x: x / PIXEL, y: y / PIXEL }, { s } = this
    // After a tap it stays for a while, to be read.
    if (touch && type !== 'down') { this.read = 3.5; return }
    if (type === 'leave') { this.mouse = null; return }
    this.mouse = m; this.read = 0
    const d = this.dogAt, onDog = !!d && Math.hypot(d[0] - m.x, d[1] - m.y) < 14, gate = this.gateAt(m.x, m.y, touch)
    if (!touch) this.canvas.style.cursor = onDog || gate >= 0 ? 'pointer' : ''
    if (type !== 'down') return
    if (onDog) { shoo(s); this.sound('dog') } else if (gate >= 0) { turn(s, gate); this.sound('gate') }
  }
  /** What helps most comes first, for whoever lets someone else do the clicking. */
  key() {
    const { s } = this
    if (this.up || shoo(s)) return
    const order = [2, 6, 7, 1, 5, 0, 4, 3], up = order.find((i) => i < 4 && !filled(s, i)), down = order.find((i) => i > 3 && !filled(s, i)), next = order.find((i) => !filled(s, i)), two = s.upgrades.includes('both')
    if (two) { if (up !== undefined) aim(s, up); if (down !== undefined) aim(s, down) } else if (next !== undefined && filled(s, leads(s))) aim(s, next)
  }
  spot(id: string): Spot | null { if (id !== 'halve') return null; const [x, y] = this.at(0.08, 0.96); return { x: x * PIXEL, y: y * PIXEL, dx: 0, dy: 0 } }
  look() {
    const { mouse: m, s } = this
    if (!m || this.up) return null
    const i = this.partAt(m.x, m.y)
    if (i < 0 || this.gateAt(m.x, m.y) >= 0) return null
    const rows: Row[] = [PARTS[i].name, ['How full', percent(Math.floor((100 * s.full[i]) / cap(s, i)))], ['Room', fmt(cap(s, i) * MANY)], filled(s, i) ? 'It helps while it is full:' : 'Once it is full:', PARTS[i].gift]
    return { rows, x: m.x * PIXEL, y: (m.y - this.r(i)) * PIXEL }
  }
  bought(id: string) {
    const [x, y] = this.node(0)
    if (id === 'halve') { this.cut = 0.7; this.sound('cut') }
    return this.ripple(x, y)
  }
  leave() { this.canvas.style.cursor = ''; return Promise.resolve() }

  // ---- the last night
  whereIs(i: number): [number, number] { return this.node(i + 7) }
  nodeAt(x: number, y: number) { return this.partAt(x, y) }

  // ---- picture
  private veins = document.createElement('canvas')
  private veinKey = ''
  /** The veins, with the way that is open in red. They are drawn again only when a gate turns. */
  private paintVeins(way: Set<number>) {
    const { W, H, veins } = this, key = [W, H, ...way].join()
    if (key === this.veinKey) return
    this.veinKey = key; veins.width = W; veins.height = H
    const g = veins.getContext('2d')!, line = ([ax, ay]: number[], [bx, by]: number[], wide: number, c: string) => {
      const d = Math.hypot(bx - ax, by - ay)
      g.fillStyle = c
      for (let k = 0; k <= d; k++) g.fillRect(Math.round(ax + ((bx - ax) * k) / d - wide / 2), Math.round(ay + ((by - ay) * k) / d - wide / 2), wide, wide)
    }
    for (const on of [false, true]) for (let n = 1; n < 15; n++) if (way.has(n) === on) { const a = this.node((n - 1) >> 1), b = this.node(n); line(a, b, 5, '#26101f'); line(a, b, 3, on ? '#d9483b' : '#6b2f45') }
  }
  frame(dt: number) {
    const { s, ctx } = this
    const { clock } = this
    if (!this.begin(dt)) return
    const { W, H } = this
    if (this.read > 0 && (this.read -= dt) <= 0) this.mouse = null
    this.cough = Math.max(0, this.cough - dt)
    this.paintGround()
    const shake = this.cough && !this.still ? Math.round(Math.sin(this.cough * 50) * 2) : 0
    ctx.drawImage(this.ground, shake, 0)
    const way = new Set<number>()
    if (!this.up) {
      for (const first of s.upgrades.includes('both') ? [1, 2] : [1 + s.gates[0]]) for (let n = first; ; n = n * 2 + 1 + s.gates[n]) { way.add(n); if (n >= 7) break }
      this.paintVeins(way); ctx.drawImage(this.veins, 0, 0)
    }
    PARTS.forEach((p, i) => {
      const [x, y] = this.node(i + 7), now = filled(s, i), k = Math.min(1, s.full[i] / cap(s, i)), img = this.part(i, now ? 12 : Math.min(11, Math.floor(k * 12)), !!this.up && this.up[i] < 1), breath = now && !this.still && !this.up ? Math.round(Math.sin(clock * (p.id === 'lungs' ? 3 : 1.6) + i)) : 0
      ctx.drawImage(img, Math.round(x - img.width / 2 + shake), Math.round(y - img.height / 2 - (this.wave.hits(x, y) ? 3 : 0)), img.width + breath, img.height + breath)
      if (this.up) return
      if (now && !this.was[i]) { this.pops.push({ i, age: 0 }); this.sound('full'); if (p.id === 'lungs') { this.cough = 0.9; this.say('Somebody coughed.') } }
      this.was[i] = now
      const r = this.r(i)
      if (!now) { this.box(x - r * 0.7, y + r + 1, r * 1.4, 2, '#26101f'); this.box(x - r * 0.7, y + r + 1, r * 1.4 * k, 2, '#f7c531') }
      else { this.box(x + r * 0.7, y - r - 5, 1, 7, '#f7f4ea'); this.box(x + r * 0.7 + 1, y - r - 5, 4, 3, '#f7c531') }
      if (way.has(i + 7) && !now) { ctx.fillStyle = '#ffd766'; for (let a = 0; a < 6.28; a += 4 / r) ctx.fillRect(Math.round(x + Math.cos(a + clock) * (r + 4)), Math.round(y + Math.sin(a + clock) * (r + 4)), 1, 1) }
    })
    if (this.up) return
    // At each beat they run one stretch, and wait there for the next.
    const run = Math.min(1, s.beat / 0.55), k = run * run * (3 - 2 * run), many = Math.min(7, 1 + Math.floor(Math.log2(batch(s)) * 0.8)), w = Math.max(5, Math.round(9 * 0.9 ** s.halves))
    for (const [f, q] of s.flocks.entries()) {
      const a = this.node(q.from), b = this.node(q.to)
      for (let i = 0; i < many; i++) { const u = Math.max(0, Math.min(1, k * 1.12 - i * 0.02)), ox = (hash(i, f + 3) - 0.5) * 7 * (i ? 1 : 0), oy = (hash(f + 5, i) - 0.5) * 6 * (i ? 1 : 0), img = sheep(w, 3, run < 1 ? Math.floor(clock * 9 + i) % 2 : 0, b[0] < a[0] ? 'l' : 'r', false); ctx.drawImage(img, Math.round(a[0] + (b[0] - a[0]) * u + ox - w / 2), Math.round(a[1] + (b[1] - a[1]) * u + oy - img.height / 2)) }
    }
    const hot = this.mouse ? this.gateAt(this.mouse.x, this.mouse.y) : -1
    for (let g = 6; g >= 0; g--) {
      const [x, y] = this.node(g), [u, v] = this.node(g * 2 + 1 + s.gates[g]), d = Math.hypot(u - x, v - y), dx = (u - x) / d, dy = (v - y) / d, c = hot === g ? '#ffd766' : '#f7f4ea'
      if (!g) {
        // The heart, larger for a moment at every beat.
        const big = this.U * 0.05 * (1 + (this.still ? 0 : 0.25 * Math.max(0, 1 - s.beat * 4)))
        for (const [q, col] of [[1.35, '#26101f'], [1.1, '#d9483b']] as const) for (let j = -big * q; j < big * q * 1.2; j++) { const t = j / (big * q), half = t < 0 ? Math.sqrt(1 - t * t) : 1 - t / 1.2; if (half > 0) this.box(x - half * big * q, y + j, half * big * q * 2, 1, col) }
      } else { this.box(x - 4, y - 4, 9, 9, '#26101f'); this.box(x - 3, y - 3, 7, 7, '#a83f4d') }
      if (!g && s.upgrades.includes('both')) continue
      for (let k2 = -2; k2 < 6; k2++) this.box(x + dx * k2 - 1, y + dy * k2 - 1, 2, 2, c)
      for (const q of [-1, 1]) for (let k2 = 0; k2 < 3; k2++) this.box(x + dx * (5 - k2) - dy * q * k2, y + dy * (5 - k2) + dx * q * k2, 1, 1, c)
    }
    if (s.beats !== this.beats) { this.beats = s.beats; this.sound('beat') }
    const d = this.dogAt
    if (d) { const img = dog(23, Math.floor(clock * 3) % 2, d[0] > W / 2, true); this.box(d[0] - 12, d[1] + 2, 24, 7, 'rgba(20,8,22,.55)'); ctx.drawImage(img, Math.round(d[0] - img.width / 2), Math.round(d[1] - img.height / 2)) }
    for (const o of this.pops) { o.age += dt; const [x, y] = this.node(o.i + 7); ctx.globalAlpha = Math.max(0, 1 - o.age); for (let a = 0; a < 10; a++) this.box(x + Math.cos(a * 0.63) * (this.r(o.i) + o.age * 16), y + Math.sin(a * 0.63) * (this.r(o.i) + o.age * 16), 2, 2, '#ffd766'); ctx.globalAlpha = 1 }
    this.pops = this.pops.filter((o) => o.age < 1)
    if (all(s) && !this.still) { ctx.globalAlpha = 0.06 + 0.05 * Math.sin(clock * 4); this.box(0, 0, W, H, '#ffd766'); ctx.globalAlpha = 1 }
    this.end()
  }
}
