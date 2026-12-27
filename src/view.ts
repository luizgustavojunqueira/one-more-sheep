import type { Row } from './act.ts'

export const PIXEL = 3 // screen pixels per drawn pixel

/** Where a sign stands, in screen pixels, and which side of that point it should lean to. */
export interface Spot { x: number; y: number; dx: number; dy: number; adrift?: boolean }

/** What a place on the map has to say, and what can be made of it. */
export interface Choice { icon: string; name: string; note: string; on: boolean; off?: boolean; act: () => void }
export interface Card { rows: Row[]; choices?: Choice[] }

export interface View<S> {
  /** Label of the button that stands in for the pointer when playing by keyboard. */
  hint: string
  load(s: S): void
  frame(dt: number): void
  pointer(type: 'move' | 'down' | 'up' | 'leave', x: number, y: number, touch: boolean): void
  key(): void
  spot(id: string): Spot | null
  /** What a pact that does the clicking does here, if it is not the same as the key. */
  help?(): void
  /** The button in the bar that the next click on the map would press. */
  aiming?: string
  /** Tooltip for whatever part of the map is under the pointer. */
  look?(): { rows: Row[]; x: number; y: number } | null
  /** For maps that can be moved about. Taps are then told apart from drags. */
  pan?(dx: number, dy: number): void
  zoom?(by: number, x: number, y: number): void
  /** The place that was tapped. */
  tap?(x: number, y: number): string | null
  choose?(id: string | null): void
  /** Something was just bought. Says where on the screen it does its work, and starts showing it from there. */
  bought?(id: string): { x: number; y: number } | null
  /** Everyone leaves, before the next act. */
  leave?(): Promise<void>
  card?(id: string): Card
  ticked?(result: number[]): void
}

/** Whether the player asked for less movement in the settings, or anywhere. */
export const still = () => document.body.classList.contains('still')
export const calm = () => still() || matchMedia('(prefers-reduced-motion: reduce)').matches

export interface At { x: number; y: number; scale: number }
/** Draws a picture made while looking at one place for whoever now looks at another. */
export function project(ctx: CanvasRenderingContext2D, now: At, image: CanvasImageSource, at: At, width: number, height: number) {
  const k = now.scale / at.scale
  const x = ctx.canvas.width / 2 + (at.x - now.x) * now.scale - (width / 2) * k, y = ctx.canvas.height / 2 + (at.y - now.y) * now.scale - (height / 2) * k
  ctx.imageSmoothingEnabled = false
  if (k === 1) ctx.drawImage(image, Math.round(x), Math.round(y)); else ctx.drawImage(image, x, y, width * k, height * k)
}
export type Job = Generator<void, void, void>
/**
 * A background too costly for one frame. It is painted a few rows at a time, however slow the computer,
 * and until it is done the last one stands in, stretched to where it belongs.
 */
export class Slow {
  private shown = document.createElement('canvas')
  private next = document.createElement('canvas')
  private job: Job | null = null
  private ready = false
  private at: At = { x: 0, y: 0, scale: 1 }
  private going: At = this.at
  private key = ''
  private was: At = this.at
  private from: { x: number; y: number; by: number } | null = null
  private grown = 1 // how far the new picture has spread over the old one
  private began = 0
  /** The next picture spreads out from this point, in drawn pixels, instead of being there all at once. */
  spread(x: number, y: number) { if (!still()) this.from = { x, y, by: performance.now() + 2500 } }
  /** Changes whenever a new picture is up. */
  version = 0
  forget() { this.key = ''; this.job = null; this.ready = false }
  update(W: number, H: number, key: string, at: At, start: (g: CanvasRenderingContext2D) => Job) {
    if (this.grown < 1) { this.grown = Math.min(1, (performance.now() - this.began) / 1100); return }
    if (key !== this.key && !this.job) {
      this.key = key
      this.going = { ...at }
      this.next.width = W; this.next.height = H
      this.job = start(this.next.getContext('2d')!)
    }
    if (!this.job) return
    const end = performance.now() + (this.ready ? 2 : 6)
    do if (this.job.next().done) {
      [this.shown, this.next] = [this.next, this.shown]
      if (this.ready && this.from && performance.now() < this.from.by && this.next.width === W) { this.was = this.at; this.grown = 0; this.began = performance.now() } else this.from = null
      this.at = this.going; this.job = null; this.ready = true; this.version++
      return
    } while (performance.now() < end)
  }
  get up() { return this.ready }
  get image() { return this.ready ? this.shown : this.next }
  /** Draws it for wherever the player is looking now. */
  draw(ctx: CanvasRenderingContext2D, now: At, image: CanvasImageSource = this.image) {
    if (this.grown < 1 && this.from && image === this.shown) {
      this.put(ctx, now, this.next, this.was)
      const { width: W, height: H } = ctx.canvas
      ctx.save(); ctx.beginPath(); ctx.arc(this.from.x, this.from.y, this.grown * Math.hypot(W, H), 0, 7); ctx.clip()
      this.put(ctx, now, this.shown, this.at)
      ctx.restore()
      return
    }
    this.put(ctx, now, image, this.ready ? this.at : this.going)
  }
  private put(ctx: CanvasRenderingContext2D, now: At, image: CanvasImageSource, at: At) { project(ctx, now, image, at, this.image.width, this.image.height) }
}
/** A see-through picture put together pixel by pixel out of small drawings. */
export class Layer {
  private canvas = document.createElement('canvas')
  private image = new ImageData(1, 1)
  private px = new Uint32Array(1)
  private known = new WeakMap<HTMLCanvasElement, Uint32Array>()
  clear(W: number, H: number) {
    if (this.image.width === W && this.image.height === H) { this.px.fill(0); return }
    this.canvas.width = W; this.canvas.height = H
    this.image = new ImageData(W, H); this.px = new Uint32Array(this.image.data.buffer)
  }
  private read(img: HTMLCanvasElement) {
    let px = this.known.get(img)
    if (!px) this.known.set(img, px = new Uint32Array(img.getContext('2d')!.getImageData(0, 0, img.width, img.height).data.buffer))
    return px
  }
  stamp(img: HTMLCanvasElement, x: number, y: number) {
    const from = this.read(img), { px } = this, { width: W, height: H } = this.image, w = img.width, h = img.height, i0 = Math.max(0, -x), i1 = Math.min(w, W - x)
    for (let j = Math.max(0, -y); j < h && y + j < H; j++) for (let i = i0, a = j * w + i0, b = (y + j) * W + x + i0; i < i1; i++, a++, b++) if (from[a] >>> 24) px[b] = from[a]
  }
  stretch(img: HTMLCanvasElement, x: number, y: number, w: number, h: number) {
    const from = this.read(img), { px } = this, { width: W, height: H } = this.image, kx = img.width / w, ky = img.height / h
    for (let j = Math.max(0, -y); j < h && y + j < H; j++) for (let i = Math.max(0, -x); i < w && x + i < W; i++) { const c = from[Math.floor((j + 0.5) * ky) * img.width + Math.floor((i + 0.5) * kx)]; if (c >>> 24) px[(y + j) * W + x + i] = c }
  }
  /** A soft shadow, darkening whatever is there. */
  shade(x: number, y: number, w: number, h: number) {
    const { px } = this, { width: W, height: H } = this.image
    for (let j = Math.max(0, y); j < y + h && j < H; j++) for (let i = Math.max(0, x), o = j * W + i; i < x + w && i < W; i++, o++) {
      const c = px[o]
      if (!(c >>> 24)) px[o] = 0x3830321c
      else if (c >>> 24 === 255) px[o] = (0xff000000 | (Math.round(((c >> 16) & 255) * 0.78 + 10.6) << 16) | (Math.round(((c >> 8) & 255) * 0.78 + 11) << 8) | Math.round((c & 255) * 0.78 + 6.2)) >>> 0
    }
  }
  done() { this.canvas.getContext('2d')!.putImageData(this.image, 0, 0); return this.canvas }
}
/** Fills a picture in strips of a few rows, each pixel written by `row`. */
export function* strips(g: CanvasRenderingContext2D, row: (px: Uint8ClampedArray, at: number, y: number) => void, high = 2): Job {
  const { width: W, height: H } = g.canvas, img = g.createImageData(W, high)
  for (let y = 0; y < H; y += high) {
    for (let j = 0; j < high && y + j < H; j++) row(img.data, j * W * 4, y + j)
    g.putImageData(img, 0, y)
    yield
  }
}

/** A phone held upright: maps start closer, and what stands on them is drawn smaller. */
export const handheld = (W: number, H: number) => W < 300 && H > W * 1.15

/** Where the player is looking on a map that fills the screen at its widest. */
export class Camera {
  zoom = 1
  private u = 0
  private v = 0
  W = 0
  H = 0
  max: number
  min = 1
  private fills = 1 // how much of the screen's height the map takes at zoom 1
  private wide = 1 // and of its width
  constructor(max: number) { this.max = max }
  reset() { this.zoom = 1; this.u = this.v = 0 }
  size(W: number, H: number, fills = 1, wide = 1) { this.W = W; this.H = H; this.fills = fills; this.wide = wide; this.settle() }
  X(x: number) { return this.W / 2 + (x - this.W / 2 - this.u) * this.zoom }
  Y(y: number) { return this.H / 2 + (y - this.H / 2 - this.v) * this.zoom }
  /** From the screen back to the map. */
  back(x: number, y: number) { return [(x - this.W / 2) / this.zoom + this.W / 2 + this.u, (y - this.H / 2) / this.zoom + this.H / 2 + this.v] }
  pan(dx: number, dy: number) { this.u -= dx / PIXEL / this.zoom; this.v -= dy / PIXEL / this.zoom; this.settle() }
  /** Moves part of the way to having x, y in the middle. True once it is there. */
  towards(zoom: number, x: number, y: number, k: number) {
    const u = x - this.W / 2, v = y - this.H / 2, near = Math.abs(this.zoom / zoom - 1) < 0.004
    if (near) k = 1
    this.zoom *= (zoom / this.zoom) ** k
    this.u += (u - this.u) * k; this.v += (v - this.v) * k
    this.settle()
    return near
  }
  /** Whatever is under the fingers stays under them. */
  by(k: number, x: number, y: number) {
    const [a, b] = this.back(x / PIXEL, y / PIXEL)
    this.zoom = Math.max(this.min, Math.min(this.max, this.zoom * k))
    const [c, d] = this.back(x / PIXEL, y / PIXEL)
    this.u += a - c; this.v += b - d
    this.settle()
  }
  private settle() {
    const mu = Math.max(0, (this.W / 2) * (this.wide - 1 / this.zoom)), mv = Math.max(0, (this.H / 2) * (this.fills - 1 / this.zoom))
    this.u = Math.max(-mu, Math.min(mu, this.u)); this.v = Math.max(-mv, Math.min(mv, this.v))
  }
}

// Morning to dusk.
const LIGHT: [number, number[]][] = [[0, [255, 250, 236]], [0.6, [255, 255, 255]], [0.84, [255, 232, 190]], [0.94, [222, 178, 178]], [1, [92, 100, 168]]]
export function daylight(t: number) {
  t = Math.max(0, Math.min(1, t))
  const i = Math.max(1, LIGHT.findIndex(([at]) => at >= t))
  const [a, from] = LIGHT[i - 1], [b, to] = LIGHT[i], k = (t - a) / (b - a)
  return `rgb(${from.map((c, j) => Math.round(c + (to[j] - c) * k)).join()})`
}
export function tint(ctx: CanvasRenderingContext2D, color: string) {
  ctx.globalCompositeOperation = 'multiply'
  ctx.fillStyle = color
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.globalCompositeOperation = 'source-over'
}
/** A line of short strokes, one every `step`, which may start `from` further along and stop `short` of the end. */
export function dashes(ctx: CanvasRenderingContext2D, x: number, y: number, ex: number, ey: number, step: number, from = 0, short = 0, w = 1, h = 1) {
  const d = Math.hypot(ex - x, ey - y) || 1
  for (let k = from; k < d - short; k += step) ctx.fillRect(Math.round(x + ((ex - x) * k) / d), Math.round(y + ((ey - y) * k) / d), w, h)
}
export function fit(canvas: HTMLCanvasElement) {
  const W = Math.ceil(canvas.clientWidth / PIXEL), H = Math.ceil(canvas.clientHeight / PIXEL)
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H }
  return [W, H]
}

/** A ripple that runs over the map from whatever was just bought, and makes the flock jump as it goes by. */
export class Wave {
  private x = 0
  private y = 0
  private r = -1
  private wait = 0
  start(x: number, y: number) { this.x = x; this.y = y; this.r = 0; this.wait = 0.3 }
  get on() { return this.r >= 0 && this.wait <= 0 }
  step(dt: number, W: number, H: number) {
    if (this.r < 0) return
    if ((this.wait -= dt) > 0) return
    this.r += dt * Math.hypot(W, H) * 0.9
    if (this.r > Math.hypot(W, H)) this.r = -1
  }
  /** Whether it is passing over this point right now. */
  hits(x: number, y: number) { return this.on && Math.abs(Math.hypot(x - this.x, y - this.y) - this.r) < 7 }
  draw(ctx: CanvasRenderingContext2D) {
    if (!this.on) return
    const fade = 1 - this.r / Math.hypot(ctx.canvas.width, ctx.canvas.height), n = Math.ceil(this.r * 1.6) + 8
    ctx.fillStyle = `rgba(255,253,244,${(0.55 * fade).toFixed(2)})`
    for (let i = 0; i < n; i++) if (i % 5 < 3) ctx.fillRect(Math.round(this.x + Math.cos((i / n) * 6.2832) * this.r), Math.round(this.y + Math.sin((i / n) * 6.2832) * this.r), 1, 1)
  }
}
