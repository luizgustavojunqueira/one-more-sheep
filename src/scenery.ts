import { hash } from './act.ts'

// The country around the farm: a river, a road with a bridge, and the neighbours' fields.

interface Rect { x: number; y: number; w: number; h: number }
type Color = [number, number, number]
export type Patch = 'meadow' | 'wood' | 'wheat' | 'plough' | 'clover'

const COLORS: Record<Patch, Color> = { meadow: [100, 150, 82], wood: [84, 132, 78], wheat: [172, 156, 88], plough: [128, 104, 78], clover: [110, 154, 98] }
const PETALS = ['#f7f4ea', '#f2cf5b', '#e79bb0', '#f7f4ea', '#c9a2dd']
const RIVER = 0.34, ROAD = 0.17

export class Scenery {
  private creek: Rect
  private home: { x: number; y: number }
  private side: number
  private known = new Map<number, Patch>()

  constructor(creek: Rect, home: { x: number; y: number }, mirror: boolean) {
    this.creek = creek; this.home = home; this.side = mirror ? 1 : -1
  }

  /** Runs along the creek field from end to end, then wanders off both ways. */
  riverY(x: number) {
    const { creek } = this, mid = creek.x + creek.w / 2, off = Math.max(0, Math.abs(x - mid) - creek.w / 2)
    return creek.y + creek.h * 0.55 + 0.3 * Math.sin(x * 1.2) + (x > mid ? -1.9 : 1.7) * (1 - Math.cos(off * 0.33))
  }
  roadX(y: number) { return this.home.x + this.side * 1.75 + 0.35 * Math.sin(y * 0.8) + 0.9 * Math.sin(y * 0.17) }
  /** How far a point is from the middle of the water. */
  fromRiver(x: number, y: number) {
    const at = this.riverY(x), slope = (this.riverY(x + 0.05) - at) / 0.05
    return Math.abs(y - at) / Math.sqrt(1 + slope * slope)
  }
  wet(x: number, y: number, margin = 0) { return this.fromRiver(x, y) < RIVER + margin }
  onRoad(x: number, y: number, margin = 0) {
    const road = this.roadX(y), lane = this.home.y - 0.2, from = Math.min(road, this.home.x), to = Math.max(road, this.home.x)
    return Math.abs(x - road) < ROAD + margin || (Math.abs(y - lane) < ROAD * 0.6 + margin && x > from && x < to)
  }
  private cell(x: number, y: number) {
    const u = (x + 0.5 * Math.sin(y * 0.5)) / 8 + 0.18, v = (y + 0.6 * Math.sin(x * 0.4 + 1)) / 6 + 0.34
    const cu = Math.floor(u), cv = Math.floor(v), key = (cu + 500) * 1000 + cv + 500
    let kind = this.known.get(key)
    if (!kind) {
      const h = hash(cu + 511, cv + 907)
      kind = h < 0.3 ? 'meadow' : h < 0.58 ? 'wood' : h < 0.72 ? 'wheat' : h < 0.81 ? 'plough' : 'clover'
      this.known.set(key, kind)
    }
    return { kind, edge: Math.min((u - cu) * 8, (cu + 1 - u) * 8, (v - cv) * 6, (cv + 1 - v) * 6), v }
  }
  patch(x: number, y: number): Patch { return this.cell(x, y).kind }

  /** The ground as it was before the farm reached it. */
  wild(x: number, y: number, lump: number): Color {
    const { kind, edge, v } = this.cell(x, y), c = COLORS[kind]
    if (edge < 0.09 + lump * 0.07) return lump > 0.5 ? [66, 116, 68] : [56, 100, 62]
    const row = kind === 'wheat' || kind === 'plough' ? (((v * 21) % 1) + 1) % 1 < 0.4 ? -14 : 4 : lump > 0.4 ? -5 : 0
    return [c[0] + row, c[1] + row, c[2] + row]
  }

  /** Water, its banks, the road and the bridge lie over any field. Null where there is only grass. */
  over(x: number, y: number, n: number, d: number, lane: number): Color | null {
    const near = Math.abs(x - lane)
    // Most of the land is far from both.
    if (d >= RIVER + 0.07 && near >= ROAD && Math.abs(y - this.home.y + 0.2) >= ROAD * 0.6) return null
    const road = this.onRoad(x, y)
    if (d < RIVER + 0.07 && near < ROAD + 0.07) {
      if (!road) return [96, 70, 54]
      return (((y * 9) % 1) + 1) % 1 < 0.22 ? [112, 82, 62] : [156, 118, 84]
    }
    if (d < RIVER) { const w = (n > 0.93 ? 24 : 0) + (d > RIVER * 0.72 ? 14 : 0); return [82 + w, 148 + w, 186 + w] }
    if (d < RIVER + 0.07) return n > 0.5 ? [196, 178, 128] : [180, 162, 114]
    if (road) { const w = n > 0.85 ? 12 : n < 0.12 ? -12 : 0; return [186 + w, 160 + w, 116 + w] }
    return null
  }

  /** Tufts, flowers, stones and reeds. Too small to see once the farm is large. */
  *details(g: CanvasRenderingContext2D, W: number, H: number, cam: { x: number; y: number; scale: number }, owned: (x: number, y: number) => boolean): Generator<void, void, void> {
    const { scale } = cam, step = 0.42
    if (scale < 13) return
    const u = Math.max(1, Math.round(scale / 45))
    const x0 = Math.floor((cam.x - W / 2 / scale) / step), x1 = (cam.x + W / 2 / scale) / step
    const y0 = Math.floor((cam.y - H / 2 / scale) / step), y1 = (cam.y + H / 2 / scale) / step
    for (let j = y0; j <= y1; j++) { yield; for (let i = x0; i <= x1; i++) {
      const pick = hash(i + 31, j + 77)
      const x = (i + hash(i, j + 5)) * step, y = (j + hash(i + 9, j)) * step
      const px = Math.round((x - cam.x) * scale + W / 2), py = Math.round((y - cam.y) * scale + H / 2)
      const dot = (dx: number, dy: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(px + dx * u, py + dy * u, w * u, h * u) }
      const d = this.fromRiver(x, y)
      if (this.onRoad(x, y, 0.08)) continue
      if (d < RIVER + 0.16) {
        if (d > RIVER - 0.04 && pick < 0.6) { dot(0, -5, 1, 5, '#4f7d45'); dot(2, -4, 1, 4, '#5f8f4c'); dot(0, -6, 1, 2, '#7a5240') }
        continue
      }
      const mine = owned(x, y), kind = this.patch(x, y)
      if (!mine && (kind === 'wheat' || kind === 'plough')) continue
      const lush = !mine && kind === 'clover' ? 0.3 : 0
      if (pick < 0.1 + lush) {
        const petal = PETALS[Math.floor(hash(Math.floor(i / 4), Math.floor(j / 3) + 60) * PETALS.length)]
        if (scale > 34) { dot(1, 1, 1, 2, '#4f8a48'); dot(0, -1, 3, 1, petal); dot(1, -2, 1, 3, petal); dot(1, -1, 1, 1, petal === '#f2cf5b' ? '#c98f3e' : '#f2cf5b') } else dot(0, 0, 1, 1, petal)
      } else if (pick < 0.34 + lush) {
        const c = mine ? '#6a9c4a' : '#4c7f48'
        dot(0, -1, 1, 2, c); dot(1, -2, 1, 3, c); dot(2, -1, 1, 2, c)
      } else if (pick > 0.985) { dot(0, -1, 4, 2, '#9a9a94'); dot(1, -2, 2, 1, '#b6b5ac'); dot(0, 1, 4, 1, '#77787a') }
    } }
  }
}
