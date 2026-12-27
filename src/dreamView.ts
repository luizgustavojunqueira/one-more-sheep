import { fill, fmt, has, hash, type Row } from './act.ts'
import { FALL_SECONDS, TOO_MUCH, birthEvery, heaviest, matches, shy, merge, pairs, room, type Dream, type Ewe } from './dream.ts'
import { building, hollow, make, sheep } from './sprites.ts'
import { calm, handheld, PIXEL, Slow, fit, strips, type Job, type Spot, type View, Wave } from './view.ts'

// One color for each size, so a pair can be told at a glance.
const HUES = ['#6f8fe8', '#5fc6c0', '#8ad06a', '#f0d060', '#f09a4c', '#e8604f', '#e56aa8', '#a873e0', '#5a6cf0', '#4ad0f0', '#7af0a0', '#fff07a', '#ff9f6a', '#ff6a8a', '#b98a5a', '#ffffff']
const hueOf = (level: number) => HUES[level] ?? HUES[level % 14]

export class DreamView implements View<Dream> {
  hint = 'Put two equal sheep together'
  private s!: Dream
  private ctx: CanvasRenderingContext2D
  private canvas: HTMLCanvasElement
  private onMerge: (level: number, byHand: boolean) => void
  private seen = new Map<number, number>() // level of each sheep at the last frame
  private pop = new Map<number, number>() // seconds since it grew
  private W = 0
  private H = 0
  private clock = 0
  private ground = new Slow()
  private mouse: { x: number; y: number } | null = null
  private held: Ewe | null = null
  private flash: { x: number; y: number; age: number; color: string; size: number }[] = []

  constructor(canvas: HTMLCanvasElement, onMerge: (level: number, byHand: boolean) => void) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
    this.onMerge = onMerge
  }
  load(s: Dream) { this.s = s; this.ground.forget(); this.held = null; this.mouse = null; this.seen.clear(); this.pop.clear(); for (const e of s.flock) e.held = false }

  private get land() {
    // A phone gives the field all it has.
    if (handheld(this.W, this.H)) { const w = this.W - 10, h = Math.min(this.H - 46, w * 1.45); return { x: 5, y: Math.round((this.H - h) / 2) - 1, w, h } }
    const w = Math.min(this.W - 20, this.H * 1.25), h = Math.min(this.H - 70, w * 1.1)
    return { x: (this.W - w) / 2, y: (this.H - h) / 2 + 12, w, h }
  }
  private size(level: number) { return Math.round(Math.min(this.land.w, this.land.h * 1.2) * (0.085 + Math.min(level, 24) * 0.0105) * (handheld(this.W, this.H) ? 1.2 : 1)) }
  private at(e: Ewe) { const l = this.land; return { x: l.x + e.x * l.w, y: l.y + e.y * l.h } }
  private under(x: number, y: number, not?: Ewe) {
    let best: Ewe | null = null, near = Infinity
    for (const e of this.s.flock) {
      if (e === not) continue
      const p = this.at(e), w = this.size(e.level), d = Math.hypot(p.x - x, p.y - w * 0.4 - y)
      if (d < Math.max(8, w * 0.6) && d < near) { near = d; best = e }
    }
    return best
  }

  pointer(type: 'move' | 'down' | 'up' | 'leave', x: number, y: number) {
    const m = { x: x / PIXEL, y: y / PIXEL }, { s } = this
    if (type === 'leave') { if (!this.held) this.mouse = null; return }
    this.mouse = m
    if (type === 'down') { this.held = this.under(m.x, m.y); if (this.held) this.held.held = true }
    const e = this.held
    if (!e) return
    if (!s.flock.includes(e)) { this.held = null; return }
    const l = this.land
    e.x = e.tx = Math.max(0.04, Math.min(0.96, (m.x - l.x) / l.w)); e.y = e.ty = Math.max(0.1, Math.min(0.97, (m.y + this.size(e.level) * 0.4 - l.y) / l.h))
    if (type !== 'up') return
    e.held = false
    this.held = null
    const p = this.at(e), other = [...s.flock].filter((o) => matches(this.s, o, e)).sort((a, b) => this.gap(a, p) - this.gap(b, p))[0]
    if (other && this.gap(other, p) < Math.max(this.size(e.level), this.size(other.level)) * 0.9 && merge(s, e, other)) this.hand = other.id
  }
  private gap(e: Ewe, p: { x: number; y: number }) { const q = this.at(e); return Math.hypot(q.x - p.x, q.y - p.y) }
  private hand = 0 // the sheep last joined by the player
  /** Answers every sheep that has grown since the last frame, however it happened. */
  private grown() {
    const born = this.s.deeper !== this.depth
    this.depth = this.s.deeper
    for (const e of this.s.flock) {
      const before = this.seen.get(e.id)
      this.seen.set(e.id, e.level)
      if (before === undefined || before >= e.level) continue
      this.pop.set(e.id, 0)
      if (born && e.id !== this.hand) continue // all the small ones at once: no need for a ring each
      this.flash.push({ ...this.at(e), age: 0, color: hueOf(e.level), size: this.size(e.level) })
      this.onMerge(e.level, e.id === this.hand)
      if (e.id === this.hand) this.hand = 0
    }
  }
  private depth = 0
  key() { const { s } = this, black = s.flock.find((e) => e.kind === 'black'), big = s.flock.filter((e) => e !== black && e.level <= shy(s)).sort((a, b) => b.level - a.level)[0]
    const two = pairs(s)[0] ?? (black && big ? [black, big] as [Ewe, Ewe] : null); if (two && merge(this.s, ...two)) this.hand = two[1].id }
  spot(): Spot | null { return null }

  look() {
    if (!this.mouse || this.held || this.s.broken) return null
    const e = this.under(this.mouse.x, this.mouse.y)
    if (!e) return null
    const n = 2 ** e.level, p = this.at(e)
    const rows: Row[] = [n === 1 ? 'A universe' : fill('{n} universes', { n: fmt(n) })]
    if (e.kind === 'black') rows.splice(0, 1, 'The black sheep', fill('Joins any sheep of up to {n} universes', { n: fmt(2 ** shy(this.s)) }))
    else {
      if (e.kind === 'ram') rows.unshift('A ram')
      if (e.kind === 'ram') rows.push('Join it to its equal and every other pair joins too')
      else if (this.s.flock.some((o) => o !== e && o.level === e.level)) rows.push('Drag it onto one just like it')
    }
    return { rows, x: p.x * PIXEL, y: (p.y - this.size(e.level) * 0.85) * PIXEL }
  }

  private *paintGround(g: CanvasRenderingContext2D, strain: number): Job {
    const { W } = this, l = this.land
    // Cracks wander outward from the middle as the load grows.
    const crack = new Set<number>()
    for (let c = 0; c < 9; c++) {
      let x = W / 2, y = l.y + l.h * 0.55, a = c * 0.698 + 0.3
      for (let k = 0; k < strain * Math.max(l.w, l.h) * 0.75; k++) {
        a += (hash(k, c + 500) - 0.5) * 0.9; a += (c * 0.698 + 0.3 - a) * 0.08
        x += Math.cos(a); y += Math.sin(a)
        const wide = strain > 0.5 ? 2 : 1
        for (let i = 0; i < wide; i++) for (let j = 0; j < wide; j++) crack.add((Math.round(y) + j) * W + Math.round(x) + i)
      }
    }
    yield
    yield* strips(g, (px, o, y) => {
      for (let x = 0; x < W; x++, o += 4) {
        const n = hash(x, y), inside = x >= l.x && x < l.x + l.w && y >= l.y && y < l.y + l.h
        let c = n > 0.997 ? [190, 190, 230] : [12, 10, 26]
        if (inside) { const d = n > 0.92 ? 12 : n < 0.08 ? -10 : 0; c = crack.has(y * W + x) ? (n > 0.8 ? [230, 220, 255] : [8, 6, 18]) : [74 + d, 66 + d, 112 + d] }
        // The field has an edge, and nothing under it.
        else if (x >= l.x && x < l.x + l.w && y >= l.y + l.h && y < l.y + l.h + 7 + hash(x >> 1, 3) * 9) c = [44 + n * 10, 34 + n * 8, 62 + n * 10]
        px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = 255
      }
    })
  }

  /** A stretch of night with a haze of one color, drawn once. Each sheep shows a piece of it that slides along. */
  private night(hue: string) {
    return make(`sky ${hue}`, 360, 150, (g) => {
      const img = g.createImageData(360, 150), tint = [1, 3, 5].map((k) => parseInt(hue.slice(k, k + 2), 16)), base = [13, 11, 31]
      for (let j = 0; j < 150; j++) for (let i = 0; i < 360; i++) {
        const n = hash(i, j), haze = Math.sin(i * 0.25 + j * 0.45) > 0.45 && (i + j) % 2 === 0, o = (j * 360 + i) * 4
        for (let k = 0; k < 3; k++) img.data[o + k] = n > 0.97 ? 255 : n > 0.93 ? tint[k] : haze ? (tint[k] + base[k]) / 2 : base[k]
        img.data[o + 3] = 255
      }
      g.putImageData(img, 0, 0)
    })
  }

  private rims = new Map<string, HTMLCanvasElement>()
  /** The glowing edge of a sheep. Past the end of the colors they go round again, with a second line. */
  private rim(w: number, pose: number, look: string, color: string, twice: boolean) {
    const key = [w, pose, look, color, twice].join()
    let c = this.rims.get(key)
    if (c) return c
    if (this.rims.size > 600) this.rims.clear()
    const { fleece } = hollow(w, pose, look), flat = document.createElement('canvas'), f = flat.getContext('2d')!
    flat.width = fleece.width; flat.height = fleece.height
    f.drawImage(fleece, 0, 0); f.globalCompositeOperation = 'source-in'; f.fillStyle = color; f.fillRect(0, 0, flat.width, flat.height)
    c = document.createElement('canvas')
    c.width = flat.width + 4; c.height = flat.height + 4
    const g = c.getContext('2d')!
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], ...(twice ? [[2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, 1], [1, -1], [-1, -1]] : [])]) g.drawImage(flat, 2 + dx, 2 + dy)
    this.rims.set(key, c)
    return c
  }
  private skins = new Map<number, { key: string; img: HTMLCanvasElement }>()
  /** The sheep itself, made again only when its legs or the stars inside it have moved. */
  private skin(e: Ewe, w: number, pose: number, look: string) {
    const hue = hueOf(e.level), black = e.kind === 'black', slide = black ? 0 : Math.floor(this.clock * 2 + e.id * 17), key = [w, pose, look, hue, slide, black].join()
    let kept = this.skins.get(e.id)
    if (!kept) {
      if (this.skins.size > 80) this.skins.clear()
      this.skins.set(e.id, kept = { key: '', img: document.createElement('canvas') })
    }
    if (kept.key === key) return kept.img
    kept.key = key
    const { fleece, rest } = hollow(w, pose, look), high = fleece.height, { img } = kept, g = img.getContext('2d')!
    if (img.width !== w || img.height !== high) { img.width = w; img.height = high } else { g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, high) }
    if (black) {
      // Its face and legs are lighter than its wool, or they would be lost in the dark.
      g.drawImage(rest, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#8a7568'; g.fillRect(0, 0, w, high)
      const wool = document.createElement('canvas'), f = wool.getContext('2d')!
      wool.width = w; wool.height = high
      f.drawImage(fleece, 0, 0); f.globalCompositeOperation = 'source-in'; f.fillStyle = '#26222f'; f.fillRect(0, 0, w, high)
      g.globalCompositeOperation = 'destination-over'; g.drawImage(wool, 0, 0)
      const u = Math.max(1, Math.round(w / 16))
      g.globalCompositeOperation = 'source-over'; g.fillStyle = '#26222f'; g.fillRect(look === 'l' ? u : w - u * 2, Math.round(high * 0.4), u, u)
      return img
    }
    // Inside it: night, a haze of its color, and stars drifting by.
    g.drawImage(fleece, 0, 0)
    g.globalCompositeOperation = 'source-in'
    const room = Math.max(1, 360 - w), at = slide % (room * 2)
    g.drawImage(this.night(hue), at < room ? at : room * 2 - at, (e.id * 31) % Math.max(1, 150 - high), w, high, 0, 0, w, high)
    g.globalCompositeOperation = 'source-over'
    g.drawImage(rest, 0, 0)
    if (e.kind === 'ram') {
      const u = Math.max(1, Math.round(w / 14)), box = (dx: number, dy: number, bw: number, bh: number, c: string) => { g.fillStyle = c; g.fillRect(look === 'l' ? w - (dx + bw) * u : dx * u, dy * u, bw * u, bh * u) }
      box(9, 1, 4, 5, '#2a2536'); box(10, 2, 3, 1, '#f7c531'); box(10, 2, 1, 3, '#f7c531'); box(10, 4, 2, 1, '#f7c531')
    }
    return img
  }
  private wave = new Wave()
  bought(id: string) {
    if (!this.W) return null
    const l = this.land, x = l.x + l.w / 2, y = id === 'fence' ? l.y + l.h : l.y + l.h / 2
    this.wave.start(x, y)
    return { x: x * PIXEL, y: y * PIXEL }
  }
  private ewe(e: Ewe, x: number, y: number, w: number, bright: boolean) {
    const walking = Math.hypot(e.tx - e.x, e.ty - e.y) > 0.006, pose = walking ? Math.floor(this.clock * 5 + e.id) % 2 : 0, look = !walking && has(this.s, 'drift') ? 'f' : e.tx < e.x ? 'l' : 'r'
    const img = this.skin(e, w, pose, look), X = Math.round(x - w / 2), Y = Math.round(y - img.height)
    // Starlight stays in the wool, and there is more of it in the heavy ones.
    if (has(this.s, 'starlight') && e.kind !== 'black') {
      const glow = 3 + e.level * 0.7 + Math.sin(this.clock * 2 + e.id)
      this.ctx.fillStyle = `rgba(255,244,194,${Math.min(0.2, 0.07 + e.level * 0.01).toFixed(2)})`
      for (const g of [glow, glow * 0.5]) { this.ctx.fillRect(Math.round(X - g), Math.round(Y - g * 0.5), Math.round(w + g * 2), Math.round(img.height + g)); this.ctx.fillRect(Math.round(X - g * 0.5), Math.round(Y - g), Math.round(w + g), Math.round(img.height + g * 2)) }
    }
    this.ctx.drawImage(this.rim(w, pose, look, bright || e.kind === 'black' ? '#ffffff' : hueOf(e.level), e.level >= HUES.length), X - 2, Y - 2)
    this.ctx.drawImage(img, X, Y)
  }

  frame(dt: number) {
    const [W, H] = fit(this.canvas)
    if (!W || !H) return
    this.W = W; this.H = H; this.clock += dt
    const s0 = this.s
    const strain = s0.endless ? 0 : Math.round((Math.max(0, heaviest(s0) - TOO_MUCH / 2) / (TOO_MUCH / 2)) * 20) / 20
    this.ground.update(W, H, [W, H, strain].join(), { x: 0, y: 0, scale: 1 }, (g) => this.paintGround(g, strain))
    this.grown()
    const { ctx, s } = this, l = this.land, fall = Math.min(1, s.broken / FALL_SECONDS)
    const top = heaviest(s), big = s.flock.find((e) => e.level === top)!, center = this.at(big)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = '#05040c'; ctx.fillRect(0, 0, W, H)
    const still = calm()
    const shake = s.endless || still ? 0 : s.broken ? 3 * (1 - fall) + 1 : top >= TOO_MUCH - 3 ? 0.6 * (top - TOO_MUCH + 4) : 0
    if (shake && Math.random() < (s.broken ? 1 : 0.25)) ctx.translate(Math.round((Math.random() - 0.5) * shake * 2), Math.round((Math.random() - 0.5) * shake * 2))
    // Everything is drawn in towards the heaviest sheep.
    const k = fall < 0.25 ? 1 : Math.max(0.001, 1 - ((fall - 0.25) / 0.7) ** 2.2)
    if (s.broken && !still) { ctx.translate(center.x, center.y); ctx.rotate((1 - k) * 2.5); ctx.scale(k, k); ctx.translate(-center.x, -center.y) }
    ctx.drawImage(this.ground.image, 0, 0)

    const rail = (y: number) => {
      ctx.fillStyle = '#5d5486'; ctx.fillRect(Math.round(l.x), y - 6, Math.round(l.w), 1); ctx.fillRect(Math.round(l.x), y - 3, Math.round(l.w), 1)
      ctx.fillStyle = '#8278ae'; for (let x = l.x; x <= l.x + l.w; x += 14) ctx.fillRect(Math.round(x), y - 8, 2, 9)
    }
    rail(Math.round(l.y))
    const house = Math.round(l.w * 0.15), hx = Math.round(l.x + l.w * 0.8)
    ctx.drawImage(building('home', house), hx - (house >> 1), Math.round(l.y - house * 0.8))
    ctx.fillStyle = '#8278ae'
    for (let y = l.y; y < l.y + l.h; y += 14) { ctx.fillRect(Math.round(l.x), Math.round(y) - 8, 2, 9); ctx.fillRect(Math.round(l.x + l.w) - 1, Math.round(y) - 8, 2, 9) }

    const over = this.held ?? (this.mouse && !s.broken ? this.under(this.mouse.x, this.mouse.y) : null)
    for (const e of [...s.flock].sort((a, b) => (s.broken && (a === big || b === big) ? (a === big ? 1 : -1) : a === this.held ? 1 : b === this.held ? -1 : a.y - b.y))) {
      const p = this.at(e), age = this.pop.get(e.id)
      let w = this.size(e.level)
      if (age !== undefined) { if (age > 0.2) this.pop.delete(e.id); else { this.pop.set(e.id, age + dt); if (!still) w = Math.round(w * (1.25 - age * 1.25)) } }
      if (s.broken && e !== big) { const t = Math.min(1, s.broken / 2); if (t === 1) continue; w = Math.max(8, Math.round(w * (1 - t * 0.7))); p.x += (center.x - p.x) * t; p.y += (center.y - p.y) * t }
      ctx.fillStyle = 'rgba(8,4,24,.4)'; ctx.fillRect(Math.round(p.x - w * 0.4), Math.round(p.y) - 1, Math.round(w * 0.75), 2)
      const hop = over && matches(this.s, e, over) ? Math.abs(Math.sin(this.clock * 6)) * 4 : 0
      this.ewe(e, p.x, p.y - hop - (e === this.held ? 5 : 0), w, e === over || hop > 0)
    }
    // The next lamb, bottom left. It waits while there is no room.
    if (!s.broken) {
      const full = s.flock.length >= room(s)
      ctx.globalAlpha = full ? 0.2 : 0.45
      const [w, up] = handheld(W, H) ? [9, 21] : [14, 26]
      ctx.drawImage(sheep(w, 3, 0, 'r', false), 8, H - up)
      ctx.globalAlpha = 1
      if (!full) { ctx.fillStyle = '#f7c531'; ctx.fillRect(8, H - up + w - 1, Math.round((w - 1) * Math.max(0, Math.min(1, 1 - s.due / birthEvery(s)))), 1) }
    }
    // The deeper the sleep, the more it shows.
    if (!s.broken) for (let k = 0; k < Math.min(7, s.deeper); k++) {
      const e = s.flock[(k * 3 + Math.floor(this.clock / 3)) % s.flock.length], p = this.at(e), f = (this.clock / 3 + k * 0.37) % 1, n = 1 + Math.round(f * 1.4), x = Math.round(p.x + this.size(e.level) * 0.3 + f * 8 + Math.sin(f * 9) * 2), y = Math.round(p.y - this.size(e.level) * 0.8 - f * 16)
      ctx.globalAlpha = 1 - f; ctx.fillStyle = '#cfc6ff'
      for (const [a, b] of [[0, 0], [1, 0], [2, 0], [2, 1], [1, 2], [0, 3], [0, 4], [1, 4], [2, 4]]) ctx.fillRect(x + a * n, y + b * n, n, n)
      ctx.globalAlpha = 1
    }
    // Starlight falls on them, and stays in the wool.
    if (has(s, 'starlight') && !s.broken) for (let k = 0; k < 26; k++) {
      const f = (this.clock * (0.16 + hash(k, 2) * 0.12) + hash(k, 1)) % 1, x = Math.round(l.x + hash(k, 3 + Math.floor(this.clock * 0.16 + hash(k, 1))) * l.w), y = Math.round(l.y - 30 + f * (l.h + 24))
      ctx.fillStyle = k % 3 ? '#fff4c2' : '#cfe0ff'; ctx.globalAlpha = Math.sin(f * Math.PI) * 0.9
      ctx.fillRect(x, y, 1, 3); ctx.fillRect(x - 1, y + 1, 3, 1); ctx.globalAlpha = 1
    }
    rail(Math.round(l.y + l.h))
    for (const f of this.flash) {
      f.age += dt
      ctx.fillStyle = f.color
      const R = f.size * 0.4 + f.age * (50 + f.size * 1.5)
      ctx.globalAlpha = Math.max(0, 1 - f.age / 0.5)
      for (let a = 0; a < 36; a++) ctx.fillRect(Math.round(f.x + Math.cos(a) * R), Math.round(f.y - 6 + Math.sin(a) * R * 0.7), 1, 1)
      ctx.globalAlpha = 1
    }
    this.flash = this.flash.filter((f) => f.age < 0.5)
    this.wave.step(dt, W, H); this.wave.draw(ctx)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    if (s.broken && still) { ctx.globalAlpha = Math.min(1, s.broken / 2); ctx.fillStyle = '#05040c'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1 }
  }
}
