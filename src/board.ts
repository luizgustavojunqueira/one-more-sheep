// What the four maps on the way down share: small drawings on a screen of their own, and a flash of white for every cut.
import { fit, PIXEL, still, Wave } from './view.ts'

export abstract class Board {
  /** On the last night: how awake each place is. Whoever is not lies down where they are, and nothing answers to being touched. */
  up: number[] | null = null
  protected canvas: HTMLCanvasElement
  protected ctx: CanvasRenderingContext2D
  protected W = 0
  protected H = 0
  protected clock = 0
  protected mouse: { x: number; y: number } | null = null
  protected cut = 0
  protected wave = new Wave()
  constructor(canvas: HTMLCanvasElement) { this.canvas = canvas; this.ctx = canvas.getContext('2d')! }

  protected box(x: number, y: number, w: number, h: number, c: string) { this.ctx.fillStyle = c; this.ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))) }
  /** Lays the map out for a window of this size. */
  protected abstract measure(): void
  /** Starts a frame. False while there is no screen to draw on. */
  protected begin(dt: number) {
    [this.W, this.H] = fit(this.canvas)
    this.measure()
    if (!this.W || !this.H) return false
    this.clock += dt; this.cut = Math.max(0, this.cut - dt); this.wave.step(dt, this.W, this.H)
    return true
  }
  /** Something bought shows its effect from here. */
  protected ripple(x: number, y: number) { this.wave.start(x, y); return { x: x * PIXEL, y: y * PIXEL } }
  /** The last thing in a frame: the ripple, and the flash. */
  protected end() {
    const { ctx } = this
    this.wave.draw(ctx)
    if (this.cut > 0) { ctx.globalAlpha = this.cut; this.box(0, 0, this.W, this.H, '#f7f4ea'); ctx.globalAlpha = 1 }
  }
  protected get still() { return still() }
}
