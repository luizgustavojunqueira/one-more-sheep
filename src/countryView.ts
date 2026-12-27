import { t } from './i18n.ts'
import { dec, fill, fmt, has, hash, noise, per, type Row } from './act.ts'
import { CAPS, CART_SECONDS, STAY, NAMES, NEXT, SEATS, TOTAL, WORKS, build, buildLeft, cheeseIn, country, countyAt, emptiest, gangsAt, lambsIn, load, sends, movingIn, onSale, sell, boost, woolIn, type Country, type Work } from './country.ts'
import { icon } from './icons.ts'
import { building, dyed, lying, person, sheep, tree, WINDOWS } from './sprites.ts'
import { handheld, PIXEL, Slow, Wave, dashes, daylight, fit, strips, tint, type Job, type Card, type Spot, type View } from './view.ts'

/** What comes out of the dye works. */
const DYES: [number, number, number][] = [[238, 120, 108], [122, 160, 232], [246, 208, 92], [150, 206, 122]]
const DOTS = 46 // sheep drawn in a full county
const SEA = [70, 128, 158], WILD = [104, 136, 92], OWN = [132, 186, 92]
/** For the scenery only. */
const KINDS = SEATS.map((_, i) => (i % 5 === 2 || i % 11 === 6 ? 'hill' : i % 5 === 4 ? 'river' : 'plain'))
const ART: Record<string, HTMLCanvasElement> = {}
const art = (name: string) => (ART[name] ??= icon(name))
const DOES = { mill: ['Weaving mill', '{n}x the wool'], barn: ['Lambing barn', '{n}x the lambs'], creamery: ['Creamery', 'Makes cheese'] } as const

// The counties are worked out once, on a grid fine enough for the closest zoom.
const FINE = 200, FW = 700, FH = 440
let grid: Int8Array | null = null
let drawing: { map: Int8Array; row: number } | null = null
/** Works out some rows of the map. Called in spare moments long before it is needed. */
export function prepare(rows: number) {
  if (grid) return true
  drawing ??= { map: new Int8Array(FW * FH), row: 0 }
  for (let k = 0; k < rows && drawing.row < FH; k++, drawing.row++) for (let i = 0; i < FW; i++) drawing.map[drawing.row * FW + i] = countyAt((i - FW / 2) / FINE, (drawing.row - FH / 2) / FINE)
  if (drawing.row < FH) return false
  grid = drawing.map
  return true
}
function gridAt(x: number, y: number) {
  if (!grid) prepare(FH)
  const i = Math.floor(x * FINE + FW / 2), j = Math.floor(y * FINE + FH / 2)
  return i < 0 || j < 0 || i >= FW || j >= FH ? -1 : grid![j * FW + i]
}

interface Dot { x: number; y: number; at: number }

interface Item { y: number; draw: () => void }
export class CountryView implements View<Country> {
  private sheets = [document.createElement('canvas'), document.createElement('canvas')]
  private queue: Item[] = []
  private drawn = 0
  private stood = ''
  hint = 'Sell to the merchant'
  private s!: Country
  private ctx: CanvasRenderingContext2D
  private canvas: HTMLCanvasElement
  private onSell: (wool: number, at: { x: number; y: number }) => void
  private ground = new Slow()
  /** On the last night: how awake each place is. Whoever is not lies down where they are. */
  up: number[] | null = null
  private lines = new Map<string, HTMLCanvasElement>() // outlines of counties, for the picture that is up
  private dots: Dot[][] | null = null
  private things: { x: number; y: number; i: number; k: number; hill: boolean }[] = []
  private W = 0
  private H = 0
  private scale = 1
  private clock = 0
  private over = -1
  private chosen = -1
  private cam = { u: 0, v: 0, zoom: 0 }
  private free = false // the player has moved the map, so leave it where it is
  private ox = 0
  private oy = 0
  private coins: { x: number; y: number; age: number }[] = []
  private walkers: { from: number; to: number; age: number; off: number; lamb?: boolean }[] = []
  private moved: Country['moved']
  private haul: { from: number; age: number }[] = [] // carts on their way to the fair

  constructor(canvas: HTMLCanvasElement, onSell: (wool: number, at: { x: number; y: number }) => void) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
    this.onSell = onSell
  }
  /** Fixed spots for the flock and for the scenery, scattered over each county. */
  private scatter() {
    const dots = SEATS.map(([sx, sy], i) => {
      const list: Dot[] = []
      for (let k = 0; list.length < DOTS && k < 4000; k++) {
        const x = sx + (hash(k, i * 3 + 1) - 0.5) * 1.1, y = sy + (hash(k, i * 3 + 2) - 0.5) * 1.1
        if (gridAt(x, y) !== i || gridAt(x, y + 0.02) !== i || list.some((d) => Math.hypot(d.x - x, d.y - y) < 0.028)) continue
        list.push({ x, y, at: hash(k, i) * 9 })
      }
      return list
    })
    SEATS.forEach(([sx, sy], i) => {
      for (let k = 0; k < 16; k++) {
        const x = sx + (hash(k, i + 60) - 0.5) * 0.7, y = sy + (hash(k, i + 90) - 0.5) * 0.7, hill = KINDS[i] === 'hill'
        if (gridAt(x, y) === i && gridAt(x + 0.05, y) === i && gridAt(x - 0.05, y) === i && k < (hill ? 9 : 11)) this.things.push({ x, y, i, k, hill })
      }
    })
    return dots
  }

  load(s: Country) { this.s = s; this.ground.forget(); this.over = this.chosen = -1; this.coins = []; this.walkers = []; this.moved = s.moved; this.free = false; this.cam.zoom = 0 }

  // On a tall screen the country is turned on its side to fill it.
  private get tall() { return this.H > this.W * 1.15 }
  private X(x: number, y: number) { return Math.round((this.tall ? -y : x) * this.scale) + this.ox }
  private Y(x: number, y: number) { return Math.round((this.tall ? x : y) * this.scale) + this.oy }
  private county(px: number, py: number) {
    const u = (px - this.ox) / this.scale, v = (py - this.oy) / this.scale
    return this.tall ? gridAt(v, -u) : gridAt(u, v)
  }
  /** A phone, where the whole country is too small to play on. */
  private get small() { return handheld(this.W, this.H) }
  /** The size on screen of something that is `n` pixels wide on the whole map. It grows with the land, but on a phone more slowly, so that zooming in makes room. */
  private big(n: number) { return Math.round(n * (this.small ? 0.75 * this.cam.zoom ** 0.6 : this.cam.zoom)) }
  /** Scale at which the whole country fits. */
  private get whole() { return this.tall ? Math.min((this.W - 8) / 2.05, (this.H - 16) / 3.3) : Math.min((this.W - 16) / 3.3, (this.H - 16) / 2.05) }

  /** Unless the player has taken over, shows what you own and what you could buy next. */
  private follow(dt: number) {
    const { cam, s } = this
    if (!this.free) {
      let u0 = 9, u1 = -9, v0 = 9, v1 = -9
      SEATS.forEach(([x, y], i) => {
        if (!s.owned[i] && !onSale(s, i)) return
        const u = this.tall ? -y : x, v = this.tall ? x : y
        u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v)
      })
      const zoom = Math.max(this.small ? 2 : 1, Math.min(3, Math.min(this.W / (u1 - u0 + 0.5), this.H / (v1 - v0 + 0.55)) / this.whole))
      const k = cam.zoom ? 1 - Math.exp(-dt * 3) : 1
      cam.zoom = Math.abs(cam.zoom / zoom - 1) < 0.004 ? zoom : cam.zoom + (zoom - cam.zoom) * k
      cam.u += ((u0 + u1) / 2 - cam.u) * k; cam.v += ((v0 + v1) / 2 - cam.v) * k
    }
    this.settle()
  }
  /** Keeps the country on the screen. */
  private settle() {
    const { cam } = this
    this.scale = this.whole * cam.zoom
    const wide = this.tall ? 1.02 : 1.65, high = this.tall ? 1.65 : 1.02
    const mu = Math.max(0, wide - this.W / 2 / this.scale), mv = Math.max(0, high - this.H / 2 / this.scale)
    cam.u = Math.max(-mu, Math.min(mu, cam.u)); cam.v = Math.max(-mv, Math.min(mv, cam.v))
    this.ox = Math.round(this.W / 2 - cam.u * this.scale); this.oy = Math.round(this.H / 2 - cam.v * this.scale)
  }
  whereIs(i: number): [number, number] { return [this.X(...SEATS[i]), this.Y(...SEATS[i])] }
  nodeAt(x: number, y: number) { return this.county(Math.floor(x), Math.floor(y)) }
  pan(dx: number, dy: number) {
    this.free = true
    this.cam.u -= dx / PIXEL / this.scale; this.cam.v -= dy / PIXEL / this.scale
    this.settle()
  }
  zoom(by: number, x: number, y: number) {
    const { cam } = this, px = x / PIXEL - this.W / 2, py = y / PIXEL - this.H / 2, before = this.scale
    this.free = true
    cam.zoom = Math.max(1, Math.min(4, cam.zoom * by))
    const after = this.whole * cam.zoom
    // Whatever is under the fingers stays under them.
    cam.u += px / before - px / after; cam.v += py / before - py / after
    this.settle()
  }

  private mouse: { x: number; y: number } | null = null
  look() {
    const c = this.mouse && this.chosen < 0 ? this.cart() : null
    if (!c || !this.onCart(this.mouse!.x, this.mouse!.y)) return null
    return { x: c.x * PIXEL, y: (c.y - this.big(20)) * PIXEL, rows: ['Wool merchant', ['You gain', t('{n} wool', { n: `+${fmt(load(this.s))}` })], ...(this.s.upgrades.includes('rail') ? [] : ['It costs you nothing. Click before they are gone.'])] as Row[] }
  }
  private onCart(x: number, y: number) {
    const c = this.cart()
    return !!c && Math.hypot(c.x - x / PIXEL, c.y - this.big(7) - y / PIXEL) < this.big(15)
  }
  pointer(type: 'move' | 'down' | 'up' | 'leave', x: number, y: number, touch: boolean) {
    this.mouse = type === 'leave' || touch ? null : { x, y }
    this.over = type === 'leave' || touch ? -1 : this.county(Math.floor(x / PIXEL), Math.floor(y / PIXEL))
  }
  /** Where the merchant is on the way from one county to another. */
  private cart() {
    const { s } = this
    if (s.cart >= 0) return null
    const own = SEATS.map((_, i) => i).filter((i) => s.owned[i]), k = Math.min(1, -s.cart / CART_SECONDS)
    const a = own[(s.trips * 7 + 3) % own.length], b = own.length > 1 ? own[(own.indexOf(a) + 1 + (s.trips % (own.length - 1))) % own.length] : NEXT[a][0]
    const [ax, ay] = SEATS[a], [bx, by] = SEATS[b], x = ax + (bx - ax) * k, y = ay + (by - ay) * k + 0.07
    return { x: this.X(x, y), y: this.Y(x, y), left: this.X(bx, by) < this.X(ax, ay), k }
  }
  private deal() {
    const c = this.cart(), got = c ? sell(this.s) : 0
    if (!c || !got) return
    for (let k = 0; k < 12; k++) this.coins.push({ x: c.x + (hash(k, this.s.trips) - 0.5) * this.big(18), y: c.y - this.big(6), age: -k * 0.03 })
    this.onSell(got, { x: c.x * PIXEL, y: (c.y - this.big(14)) * PIXEL })
  }
  private stakes = new Set<number>()
  private staked = ''
  /** Which counties have a sign up. It changes only when land is taken. */
  private signed(i: number) {
    const key = this.s.owned.join()
    if (key !== this.staked) {
      this.staked = key
      this.stakes = new Set(country.offers(this.s).filter((o) => o.place).map((o) => Number(o.id.slice(6))))
    }
    return this.stakes.has(i)
  }
  /** Whether there is anything to see or do in a county. */
  private open(i: number) { return i >= 0 && (this.s.owned[i] || this.signed(i)) }
  tap(x: number, y: number) {
    if (this.onCart(x, y)) { this.deal(); return null }
    const i = this.county(Math.floor(x / PIXEL), Math.floor(y / PIXEL))
    return this.open(i) ? `county${i}` : null
  }
  choose(id: string | null) {
    this.chosen = id ? Number(id.slice(6)) : -1
  }
  private wave = new Wave()
  private rung = new Set<number>()
  bought(id: string) {
    const { s } = this, own = SEATS.map((_, i) => i).filter((i) => s.owned[i]), first = (w: Work) => own.find((i) => s.works[i].includes(w)) ?? 0
    if (id.startsWith('county')) { this.neighbours(); return null }
    const c = id === 'rail' ? this.cart() : null, i = id === 'drover' ? gangsAt(s)[s.gangs - 1] : id === 'guild' || id === 'dye' ? first('mill') : id === 'barns' ? first('barn') : id === 'coop' || id === 'creamery' ? first('creamery') : 0
    const [x, y] = c ? [c.x, c.y] : this.whereIs(i)
    this.ground.spread(x, y); this.wave.start(x, y); this.rung.clear()
    return { x: x * PIXEL, y: y * PIXEL }
  }
  /** A new county brings new neighbours. Look at them if they are off the screen. */
  private neighbours() {
    if (SEATS.some(([x, y], i) => onSale(this.s, i) && (this.X(x, y) < 4 || this.X(x, y) > this.W - 4 || this.Y(x, y) < 4 || this.Y(x, y) > this.H - 4))) this.free = false
  }
  key() { this.deal() }

  card(id: string): Card {
    const i = Number(id.slice(6)), { s } = this
    if (!s.owned[i]) return { rows: [] }
    const walk = movingIn(s, i)
    return {
      rows: [NAMES[i], ['Sheep', `${fmt(s.flock[i])}/${fmt(CAPS[i])}`], ['Wool', per(woolIn(s, i))], ['Lambs', per(lambsIn(s, i))],
        // They spread from crowded grass to empty grass, so lambs alone do not explain the count.
        ...(Math.abs(walk) < 0.05 ? [] : [[walk > 0 ? 'Arrive from next door' : 'Leave for next door', `${walk > 0 ? '+' : '−'}${per(Math.abs(walk))}`] as Row]), ['Cheese', per(cheeseIn(s, i))]],
      choices: WORKS.map((w) => ({ icon: w === 'barn' ? 'barns' : w, name: DOES[w][0], note: fill(DOES[w][1], { n: dec(boost(s, i, w), 1).replace(/[.,]0$/, '') }), on: s.works[i].includes(w), act: () => build(s, i, w) })),
    }
  }

  spot(id: string): Spot | null {
    const i = Number(id.slice(6))
    if (!this.W || !SEATS[i]) return null
    return { x: this.X(...SEATS[i]) * PIXEL, y: this.Y(...SEATS[i]) * PIXEL, dx: 0, dy: 0 }
  }

  private *paintGround(g: CanvasRenderingContext2D): Job {
    // Held on to, since the view may move on before this is done.
    const { width: W } = g.canvas, { ox, oy, scale, tall } = this, owned = [...this.s.owned], way = has(this.s, 'road'), rail = has(this.s, 'rail')
    const X = (x: number, y: number) => Math.round((tall ? -y : x) * scale) + ox, Y = (x: number, y: number) => Math.round((tall ? x : y) * scale) + oy
    const line = (j: number) => { const out = new Int8Array(W); const v = (j - oy) / scale; for (let i = 0; i < W; i++) { const u = (i - ox) / scale; out[i] = tall ? gridAt(v, -u) : gridAt(u, v) } return out }
    // Three rows above and below, for the shallows along the coast.
    let rows = [-3, -2, -1, 0, 1, 2, 3].map(line)
    yield* strips(g, (px, o, j) => {
      if (j) rows = [...rows.slice(1), line(j + 3)]
      const [above, , , here, under, , below] = rows, b = j - oy
      for (let i = 0; i < W; i++, o += 4) {
        const k = here[i], n = hash(i - ox, b)
        let c = SEA, d = 0
        if (k < 0) {
          if (n > 0.985) c = [96, 152, 178]
          else if (above[i] >= 0 || below[i] >= 0 || here[i - 3] >= 0 || here[i + 3] >= 0) c = [118, 172, 186]
        } else {
          c = owned[k] ? OWN : WILD
          d = ((i < W - 1 && here[i + 1] !== k) || under[i] !== k ? -38 : 0) + (noise((i - ox) / 9 + k * 7, b / 9) > 0.62 ? -8 : 0) + (n > 0.94 ? 10 : n < 0.05 ? -10 : 0)
        }
        px[o] = c[0] + d; px[o + 1] = c[1] + d; px[o + 2] = c[2] + d; px[o + 3] = 255
      }
    })
    // The drove road joins every village to the next, and the railway is laid along it.
    if (way) for (let i = 0; i < SEATS.length; i++) for (const j of NEXT[i]) if (j > i && owned[i] && owned[j]) {
      const [ax, ay] = SEATS[i], [bx, by] = SEATS[j], long = Math.hypot(bx - ax, by - ay), n = Math.ceil(long * scale), wide = Math.max(1, this.big(rail ? 3 : 2))
      for (let k = 0; k <= n; k++) {
        const f = k / n, bend = Math.sin(f * Math.PI) * Math.sin(f * 5 + i) * 0.03, x = ax + (bx - ax) * f - ((by - ay) / long) * bend, y = ay + (by - ay) * f + ((bx - ax) / long) * bend, l = X(x, y), t = Y(x, y)
        if (gridAt(x, y) < 0) continue
        if (!rail) { g.fillStyle = hash(k, i * 20 + j) > 0.8 ? '#b0905f' : '#c9a878'; g.fillRect(l - (wide >> 1), t - (wide >> 1), wide, wide); continue }
        const step = Math.max(4, this.big(4)), tie = Math.max(2, this.big(2))
        if (k % step === 0) { g.fillStyle = '#6e5444'; g.fillRect(l - (tie >> 1), t - (tie >> 1), tie + this.big(1), tie + this.big(1)) }
      }
      if (rail) for (let k = 0; k <= n; k++) {
        const f = k / n, bend = Math.sin(f * Math.PI) * Math.sin(f * 5 + i) * 0.03, x = ax + (bx - ax) * f - ((by - ay) / long) * bend, y = ay + (by - ay) * f + ((bx - ax) / long) * bend
        if (gridAt(x, y) >= 0) { g.fillStyle = '#b9bccb'; g.fillRect(X(x, y), Y(x, y), Math.max(1, this.big(1)), Math.max(1, this.big(1))) }
      }
      yield
    }
    const tiny = this.big(Math.max(5, this.whole * 0.055)), deep = this.big(2)
    SEATS.forEach(([sx, sy], i) => {
      if (KINDS[i] === 'river') for (let k = -20; k < 20; k++) {
        const x = sx + k * 0.012, y = sy + 0.03 + Math.sin(k * 0.35) * 0.03
        if (gridAt(x, y) === i) { g.fillStyle = '#5c9ebe'; g.fillRect(X(x, y), Y(x, y), Math.ceil(scale * 0.013), deep) }
      }
    })
    for (const { x, y, i, k, hill } of [...this.things].sort((a, b) => Y(a.x, a.y) - Y(b.x, b.y))) {
      const px = X(x, y), py = Y(x, y)
      if (!hill) { if (k < (owned[i] ? 4 : 11)) { const t = tree(tiny + 1); g.drawImage(t, px - (t.width >> 1), py - t.height) } continue }
      for (let r = 0; r < tiny; r++) { g.fillStyle = r < tiny * 0.4 ? '#d8d6c4' : '#8d9270'; g.fillRect(px - r, py - tiny + r, r + 1, 1); g.fillStyle = r < tiny * 0.4 ? '#b9b8ad' : '#74795f'; g.fillRect(px + 1, py - tiny + r, Math.min(r, tiny * 2), 1) }
      yield
    }
  }

  /** The edge of a county, traced once and kept. */
  private outline(i: number, color: string) {
    const key = i + color
    let c = this.lines.get(key)
    if (c) return c
    // Traced on the fine map, a little coarser than the closest zoom.
    c = document.createElement('canvas')
    const Q = 2, w = FW / Q, h = FH / Q
    c.width = w; c.height = h
    const g = c.getContext('2d')!, at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : grid![y * Q * FW + x * Q]), [sx, sy] = SEATS[i]
    g.fillStyle = color
    const cx = (sx * FINE + FW / 2) / Q, cy = (sy * FINE + FH / 2) / Q
    for (let y = Math.max(0, Math.floor(cy - 80)); y < Math.min(h, cy + 80); y++) for (let x = Math.max(0, Math.floor(cx - 80)); x < Math.min(w, cx + 80); x++)
      if (at(x, y) === i && (at(x - 1, y) !== i || at(x + 1, y) !== i || at(x, y - 1) !== i || at(x, y + 1) !== i)) g.fillRect(x, y, 1, 1)
    this.lines.set(key, c)
    return c
  }

  frame(dt: number) {
    const [W, H] = fit(this.canvas)
    if (!W || !H) return
    this.W = W; this.H = H; this.clock += dt
    this.follow(dt)
    const dots = (this.dots ??= this.scatter())
    const { ctx, s, cam } = this, at = { x: cam.u, y: cam.v, scale: this.scale }
    this.ground.update(W, H, [W, H, this.scale.toFixed(3), this.ox, this.oy, s.owned.map(Number).join(''), has(s, 'road'), has(s, 'rail')].join(), at, (g) => this.paintGround(g))
    ctx.fillStyle = '#46809e'; ctx.fillRect(0, 0, W, H)
    this.ground.draw(ctx, at)

    const pick = (i: number, color: string) => {
      ctx.save()
      if (this.tall) ctx.setTransform(0, this.scale, -this.scale, 0, this.ox, this.oy); else ctx.setTransform(this.scale, 0, 0, this.scale, this.ox, this.oy)
      ctx.drawImage(this.outline(i, color), -FW / 2 / FINE, -FH / 2 / FINE, FW / FINE, FH / FINE)
      ctx.restore()
    }
    if (this.over !== this.chosen && this.open(this.over)) pick(this.over, '#dff0c0')
    if (this.chosen >= 0) {
      pick(this.chosen, '#ffffff')
    }

    const w = this.small ? Math.round(5 * this.cam.zoom ** 0.75) : this.big(Math.max(5, this.whole * 0.052)), house = this.big(Math.max(8, this.whole * 0.1)), shop = this.big(has(s, 'grand') ? 19 : 16)
    const t = country.sheep(s) / TOTAL
    const dusk = s.day === 2 ? 0.45 + 0.55 * t ** 0.3 : 0.6
    const lit: [number, number][] = [], items: Item[] = []
    const standing = () => {
    const items: Item[] = []
    dots.forEach((list, i) => {
      const n = s.flock[i] >= 1 ? Math.max(1, Math.round((s.flock[i] / CAPS[i]) * list.length)) : 0
      const out = !!this.up && this.up[i] < 1, dyes = has(s, 'dye') && s.works[i].includes('mill'), lambs = has(s, 'barns')
      for (const d of list.slice(0, n)) {
        const time = out ? 0 : this.clock * 0.3, x = this.X(d.x, d.y) + Math.round(Math.sin(time + d.at) * this.scale * 0.008), left = Math.cos(time + d.at) < 0
        const y = this.Y(d.x, d.y)
        items.push({ y, draw: () => {
          const pick = Math.floor(d.at * 100), small = lambs && pick % 4 === 0, look = t > 0.97 && s.day === 2 ? 'f' : left ? 'l' : 'r'
          let img = sheep(small ? Math.max(4, Math.round(w * 0.65)) : w, 3, 0, look, false)
          // Around a mill the flock comes out in whatever is in the vats.
          if (dyes && pick % 3 === 0) img = dyed(img, DYES[pick % DYES.length])
          if (out) img = lying(img)
          this.ctx.drawImage(img, x - (w >> 1), y - img.height) } })
      }
    })
    SEATS.forEach(([x, y], i) => {
      if (this.signed(i)) return // the sign stands there
      const X = this.X(x, y), Y = this.Y(x, y), done = s.works[i]
      if (s.owned[i] && done.length) {
        items.push({ y: Y, draw: () => done.forEach((w, k) => {
          const left = X - (shop >> 1) + (done.length > 1 ? this.big(k * 18 - 9) : 0)
          this.ctx.fillStyle = 'rgba(28,40,48,.35)'; this.ctx.fillRect(left, Y - this.big(1), shop, this.big(2))
          this.ctx.globalAlpha = s.fresh[i] > 0 ? 0.5 : 1; this.ctx.drawImage(art(w === 'barn' ? 'barns' : w), left, Y - shop, shop, shop); this.ctx.globalAlpha = 1
          this.extras(w, left, Y - shop, shop, i)
          if (!i && !k) this.fair(X, Y, shop)
        }) })
        return
      }
      const img = building(i ? 'house' : 'home', house), L = X - (house >> 1)
      items.push({ y: Y, draw: () => { this.ctx.drawImage(img, L, Y - house); if (!i) this.fair(X, Y, house) } })
    })
    return items.sort((a, b) => a.y - b.y)
    }
    this.stand([W, H, this.scale, this.ox, this.oy, SEATS.map((_, i) => +this.signed(i)).join('')].join(), W, H, standing)
    if (dusk > 0.88) SEATS.forEach(([x, y], i) => { if (!this.signed(i) && !(s.owned[i] && s.works[i].length)) for (const [fx, fy] of WINDOWS) lit.push([this.X(x, y) - (house >> 1) + Math.round(house * fx), this.Y(x, y) - house + Math.round(house * fy)]) })
    // What ties buildings together: belts from mill to mill, and milk from creameries to barns.
    if (has(s, 'guild')) this.tie('mill', 'mill', '#6b4a3a', '#f7f4ea')
    if (has(s, 'coop')) this.tie('creamery', 'barn', '#b79a5e', '#f7c531')
    // Each gang works one county, and spends the last seconds on the way to the next.
    const after = gangsAt(s, 1)
    for (const [k, a] of gangsAt(s).entries()) {
      const b = after[k], f = Math.max(0, ((s.time % STAY) / STAY - 0.75) * 4), [ax, ay] = SEATS[a], [bx, by] = SEATS[b]
      const u = ax + (bx - ax) * f + 0.07, v = ay + (by - ay) * f + 0.06 + k * 0.012, X = this.X(u, v), Y = this.Y(u, v) + (f ? Math.floor(this.clock * 8) % 2 : 0), img = person(this.big(9)), q = (n: number) => Math.max(1, this.big(n))
      items.push({ y: Y, draw: () => {
        ctx.drawImage(img, X - img.width - q(5), Y - img.height); ctx.drawImage(img, X + q(6), Y - img.height)
        ctx.fillStyle = '#2a2536'; ctx.fillRect(X - q(5), Y - q(7), q(11), q(5)); ctx.fillStyle = '#99673a'; ctx.fillRect(X - q(4), Y - q(6), q(9), q(3))
        ctx.fillStyle = '#f7f4ea'; ctx.fillRect(X - q(3), Y - q(10), q(7), q(4)); ctx.fillStyle = '#2a2536'; ctx.fillRect(X - q(4), Y - q(2), q(2), q(2)); ctx.fillRect(X + q(3), Y - q(2), q(2), q(2))
      } })
      // Wool flies while they work.
      if (!f && Math.random() < dt * 5) this.coins.push({ x: this.X(ax, ay) + (Math.random() - 0.5) * this.big(26), y: this.Y(ax, ay) - this.big(2), age: 0 })
    }
    // Every village sends a cart to the fair now and then.
    if (has(s, 'fair') && this.haul.length < 7 && Math.random() < dt * 1.6) { const from = 1 + Math.floor(Math.random() * (SEATS.length - 1)); if (s.owned[from]) this.haul.push({ from, age: 0 }) }
    for (const h of this.haul) {
      h.age += dt
      const [ax, ay] = SEATS[h.from], [bx, by] = SEATS[0], long = 3 + Math.hypot(bx - ax, by - ay) * 4, k = h.age / long
      if (k >= 1) { h.from = -1; this.coins.push({ x: this.X(bx, by), y: this.Y(bx, by) - house, age: 0 }); continue }
      const X = this.X(ax + (bx - ax) * k, ay + (by - ay) * k + 0.03), Y = this.Y(ax + (bx - ax) * k, ay + (by - ay) * k + 0.03), q = (n: number) => Math.max(1, this.big(n))
      items.push({ y: Y, draw: () => { ctx.fillStyle = '#7a5238'; ctx.fillRect(X - q(3), Y - q(3), q(6), q(2)); ctx.fillStyle = '#f7f4ea'; ctx.fillRect(X - q(2), Y - q(6), q(4), q(3)); ctx.fillStyle = '#2a2536'; ctx.fillRect(X - q(3), Y - q(1), q(1), q(1)); ctx.fillRect(X + q(2), Y - q(1), q(1), q(1)) } })
    }
    this.haul = this.haul.filter((h) => h.from >= 0)
    // The train lets off its sheep, and the lambs of the barns set out for wherever there is room.
    if (s.moved && s.moved !== this.moved) { this.moved = s.moved; for (let n = 0; n < 12; n++) this.walkers.push({ from: s.moved.from, to: s.moved.to, age: -n * 0.12, off: (n % 3 - 1) * 0.03 }) }
    if (has(s, 'barns') && Math.random() < dt * 5) {
      const to = emptiest(s), barns = SEATS.map((_, i) => i).filter((i) => s.owned[i] && s.works[i].includes('barn') && i !== to && sends(s, i))
      if (to >= 0 && barns.length) this.walkers.push({ from: barns[Math.floor(Math.random() * barns.length)], to, age: 0, off: 0.02, lamb: true })
    }
    // Sheep on their way to emptier grass. For show: the numbers move by themselves.
    if (this.walkers.length < 70 && Math.random() < dt * 14) {
      const from = Math.floor(Math.random() * SEATS.length), to = NEXT[from][Math.floor(Math.random() * NEXT[from].length)]
      if (s.owned[from] && s.owned[to] && s.flock[from] / CAPS[from] > s.flock[to] / CAPS[to] + 0.06) this.walkers.push({ from, to, age: 0, off: (Math.random() - 0.5) * 0.14 })
    }
    for (const walk of this.walkers) {
      walk.age += dt
      if (walk.age < 0) continue
      const [ax, ay] = SEATS[walk.from], [bx, by] = SEATS[walk.to], k = walk.age / 3.5, off = walk.off * Math.sin(k * Math.PI)
      const X = this.X(ax + (bx - ax) * k + off, ay + (by - ay) * k + off), Y = this.Y(ax + (bx - ax) * k + off, ay + (by - ay) * k + off) - (Math.floor(this.clock * 8 + walk.off * 90) % 2)
      items.push({ y: Y, draw: () => { const img = sheep(walk.lamb ? Math.max(4, Math.round(w * 0.7)) : w, 3, Math.floor(this.clock * 8) % 2, this.X(bx, by) < this.X(ax, ay) ? 'l' : 'r', false); ctx.drawImage(img, X, Y - img.height) } })
    }
    this.walkers = this.walkers.filter((q) => q.age < 3.5)
    items.sort((a, b) => a.y - b.y).forEach((i) => i.draw())
    // How full each county is, or how far its new building has come.
    const long = this.big(Math.max(13, this.whole * 0.13)), thick = this.big(2)
    SEATS.forEach(([x, y], i) => {
      if (!s.owned[i]) return
      const wait = buildLeft(s, i), k = wait > 0 ? 1 - wait : s.flock[i] / CAPS[i]
      const X = this.X(x, y) - (long >> 1), Y = this.Y(x, y) + this.big(3)
      ctx.fillStyle = '#2a2536'; ctx.fillRect(X - 1, Y - 1, long + 2, thick + 2)
      ctx.fillStyle = '#5a5268'; ctx.fillRect(X, Y, long, thick)
      ctx.fillStyle = wait > 0 ? '#c9c6d3' : k > 0.9 ? '#f7c531' : '#8fe06a'; ctx.fillRect(X, Y, Math.max(1, Math.round(k * long)), thick)
    })
    const c = this.cart()
    if (c) this.trader(c.x, c.y, c.left)
    for (const q of this.coins) {
      q.age += dt
      if (q.age < 0) continue
      ctx.globalAlpha = Math.max(0, 1 - q.age / 0.9)
      ctx.fillStyle = '#c9c6d3'; ctx.fillRect(Math.round(q.x), Math.round(q.y - q.age * 26), 4, 3); ctx.fillStyle = '#f7f4ea'; ctx.fillRect(Math.round(q.x), Math.round(q.y - q.age * 26), 4, 2)
      ctx.globalAlpha = 1
    }
    this.coins = this.coins.filter((q) => q.age < 0.9)
    this.wave.step(dt, W, H); this.wave.draw(ctx)
    // Every village it goes by answers with a puff.
    if (this.wave.on) SEATS.forEach((_, i) => { const [x, y] = this.whereIs(i); if (s.owned[i] && !this.rung.has(i) && this.wave.hits(x, y)) { this.rung.add(i); for (let k = 0; k < 6; k++) this.coins.push({ x: x + (hash(k, i) - 0.5) * this.big(18), y: y - this.big(4), age: -k * 0.02 }) } })
    tint(ctx, daylight(dusk))
    if (dusk > 0.88) { ctx.fillStyle = '#ffd766'; for (const [x, y] of lit) ctx.fillRect(x, y, 1, 1) }
  }

  /** Everything that stands more or less still. There are many of them, so the next picture is drawn a little in each frame while the last one shows. */
  private stand(key: string, W: number, H: number, list: () => Item[]) {
    const [shown, next] = this.sheets, live = this.ctx, moved = key !== this.stood
    if (moved || !this.queue.length) {
      this.queue = list(); this.drawn = 0
      if (next.width !== W || next.height !== H) { next.width = W; next.height = H } else next.getContext('2d')!.clearRect(0, 0, W, H)
    }
    const until = moved ? this.queue.length : Math.min(this.queue.length, this.drawn + Math.ceil(this.queue.length / 8))
    this.ctx = next.getContext('2d')!
    this.ctx.imageSmoothingEnabled = false
    while (this.drawn < until) this.queue[this.drawn++].draw()
    this.ctx = live
    this.stood = key
    if (this.drawn >= this.queue.length) { this.sheets = [next, shown]; this.queue = [] }
    if (this.sheets[0].width === W) live.drawImage(this.sheets[0], 0, 0)
  }

  /** What the shop has added to a village building. */
  private extras(what: Work, x: number, y: number, size: number, i: number) {
    const { ctx, s } = this, u = size / 16, box = (a: number, b: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x + a * u), Math.round(y + b * u), Math.max(1, Math.round(w * u)), Math.max(1, Math.round(h * u))) }
    const flag = (c: string) => { box(1, -5, 1, 11, '#4a3528'); box(2, -5, 5 + (Math.floor(this.clock * 3 + i) % 2), 4, c) }
    if (what === 'mill') {
      if (has(s, 'guild')) flag('#d9483b')
      if (has(s, 'dye')) for (let k = 0; k < 3; k++) { const f = (this.clock * 0.35 + k / 3 + i * 0.17) % 1; ctx.globalAlpha = 0.65 * (1 - f); box(11 + f * 4, -2 - f * 11, 3 + f * 2, 2 + f * 2, ['#ee786c', '#7aa0e8', '#f6d05c'][(k + i) % 3]); ctx.globalAlpha = 1 }
    } else if (what === 'creamery') {
      if (has(s, 'coop')) flag('#4f6fc4')
      if (has(s, 'creamery')) { box(12, 12, 5, 3, '#d9902f'); box(12, 12, 5, 2, '#f7c531'); box(13, 10, 3, 2, '#d9902f'); box(13, 10, 3, 1, '#ffe08a') }
    }
  }
  /** Dotted lines between buildings that work together, with goods going along them. */
  private tie(from: Work, to: Work, color: string, load: string) {
    const { ctx, s } = this, n = Math.max(1, this.big(1)), works = (i: number, w: Work) => s.owned[i] && !(s.fresh[i] > 0) && s.works[i].includes(w)
    SEATS.forEach(([ax, ay], i) => { if (works(i, from)) for (const j of NEXT[i]) if (works(j, to) && (from !== to || j > i)) {
      const x = this.X(ax, ay), y = this.Y(ax, ay) - this.big(5), ex = this.X(...SEATS[j]), ey = this.Y(...SEATS[j]) - this.big(5), d = Math.hypot(ex - x, ey - y) || 1
      ctx.fillStyle = color
      dashes(ctx, x, y, ex, ey, n * 3, 0, 0, n * 2, n)
      ctx.fillStyle = load
      for (let k = (this.clock * 14 * n + i * 9) % (n * 18); k < d; k += n * 18) ctx.fillRect(Math.round(x + ((ex - x) * k) / d), Math.round(y + ((ey - y) * k) / d) - n * 2, n * 3, n * 2)
    } })
  }
  /** The wool fair is held in the first village: a striped tent and little flags. */
  private fair(x: number, y: number, size: number) {
    if (!has(this.s, 'fair')) return
    const tent = this.big(11)
    this.ctx.drawImage(art('fair'), x + Math.round(size * 0.5), y - tent, tent, tent)
    for (let k = 0; k < 7; k++) { this.ctx.fillStyle = ['#d9483b', '#f7c531', '#5fa8e0'][k % 3]; this.ctx.fillRect(x - Math.round(size * 0.5) + this.big(k * 2.4), y - size - this.big(2) + this.big(Math.sin((k / 6) * Math.PI) * 2.5), Math.max(1, this.big(1.4)), this.big(2)) }
  }

  /** A cart, and a train once there is a railway, with a bale over it to say it is buying. */
  private trader(x: number, y: number, left: boolean) {
    const { ctx } = this, rail = this.s.upgrades.includes('rail'), f = left ? -1 : 1, roll = Math.floor(this.clock * 8) % 2
    const box = (dx: number, dy: number, w: number, h: number, c: string) => {
      const l = this.big(f > 0 ? dx : -dx - w), t = this.big(dy)
      ctx.fillStyle = c; ctx.fillRect(x + l, y + t, this.big((f > 0 ? dx : -dx - w) + w) - l, this.big(dy + h) - t)
    }
    if (rail) {
      box(-24, 0, 38, 1, '#5b4636')
      for (const d of [-24, -12]) { box(d, -7, 11, 6, '#2a2536'); box(d + 1, -6, 9, 4, '#99673a'); box(d + 1, -9, 9, 3, '#f7f4ea'); box(d + 1 + roll, -1, 2, 1, '#8d90a5'); box(d + 7 + roll, -1, 2, 1, '#8d90a5') }
      box(0, -8, 13, 7, '#2a2536'); box(1, -7, 11, 5, '#a83f35'); box(0, -12, 6, 5, '#2a2536'); box(1, -11, 4, 3, '#ffd766'); box(9, -12, 2, 4, '#2a2536')
      for (const d of [1, 5, 9]) box(d + roll, -1, 2, 1, '#8d90a5')
      const puff = (this.clock * 1.5) % 1
      ctx.globalAlpha = 1 - puff; box(8 - puff * 8, -16 - puff * 7, 4, 3, '#f7f4ea'); ctx.globalAlpha = 1
    } else {
      box(-11, -7, 13, 5, '#2a2536'); box(-10, -6, 11, 3, '#99673a'); box(-9, -9, 9, 3, '#d8c7a4')
      for (const d of [-9, -2]) { box(d, -3, 4, 4, '#2a2536'); box(d + 1 + roll, -2, 1, 1, '#c98f4e') }
      box(2, -5, 3, 1, '#5b4636'); box(5, -8, 8, 5, '#7a5238'); box(11, -11, 4, 4, '#7a5238'); box(5 + roll, -3, 1, 3, '#5b3d2a'); box(11 - roll, -3, 1, 3, '#5b3d2a')
    }
    const hop = Math.round(Math.abs(Math.sin(this.clock * 4)) * 3), top = -(rail ? 27 : 24) - hop
    const bale = (dx: number, dy: number, w: number, h: number, c: string) => { const l = this.big(dx), t = this.big(top + dy); ctx.fillStyle = c; ctx.fillRect(x + l, y + t, this.big(dx + w) - l, this.big(top + dy + h) - t) }
    bale(-7, 0, 13, 9, '#2a2536'); bale(-2, 9, 3, 2, '#2a2536')
    bale(-6, 1, 11, 7, '#ffd766')
    bale(-4, 2, 7, 4, '#f7f4ea'); bale(-4, 5, 7, 1, '#c9c6d3')
  }
}
