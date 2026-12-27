import { fill, fmt, has, hash, nearest, noise, type Row } from './act.ts'
import {
  BARK, CITIES, COLS, CONT, FORDS, FULL, GIFTS, HOME, LAND, MAX_PUSHES, MOVE_SECONDS, NEEDS, PLACES, RAID_SECONDS, RING, ROWS, SOUTH,
  aim, atGates, canStorm, citiesOf, choosing, forward, guarded, open, planet, price, push, ready, storm, target, won, type Planet, type Sail,
} from './planet.ts'
import { along, route, sea, type Route } from './route.ts'
import { belled, coated, dog, lying, sheep, tall as leggy } from './sprites.ts'
import { handheld, Camera, Layer, PIXEL, Wave, daylight, fit, project, tint, type At, type Card, type Job, type Spot, type View } from './view.ts'

const GROUND: Record<string, number[]> = { g: [126, 172, 92], f: [58, 110, 72], d: [214, 184, 122], i: [206, 222, 232], '.': [62, 116, 150] }

// The world is drawn once, finer than a cell, so it can be looked at from close by.
const F = 6, FW = COLS * F, FH = ROWS * F
/** NEW is the same ground once an upgrade has changed it, and FAR the parts nobody has sailed to yet. */
const COLOR = new Uint32Array(FW * FH), NEW = new Uint32Array(FW * FH), FAR = new Uint32Array(FW * FH), WOOL = new Uint32Array(FW * FH), CELL = new Int16Array(FW * FH), GRAIN = new Uint8Array(FW * FH)
const rgb = (r: number, g: number, b: number) => (0xff000000 | (b << 16) | (g << 8) | r) >>> 0
let drawn = 0
/** Felled trees, wells with something growing round them, trails, and boards over the sea. */
function after(land: string, x: number, y: number, n: number, was: number, r: number, k: number) {
  if (land === 'f') return hash(x >> 1, y >> 1) > 0.9 ? (y & 1 ? rgb(94, 66, 48) : rgb(196, 152, 104)) : n > 0.9 ? rgb(132, 158, 88) : rgb(116, 146, 82)
  if (land === 'd') return k > 0.4 ? was : r < 0.2 ? rgb(78, 146, 178) : r < 0.42 ? (n > 0.5 ? rgb(110, 160, 84) : rgb(92, 142, 74)) : was
  if (land === 'g') return Math.abs(noise(x / 13 + 40, y / 13) - 0.5) < 0.025 ? rgb(166, 138, 92) : was
  if (land === '.') { const row = Math.floor(y / 3); return y % 3 === 2 || (x + row * 5) % 11 === 0 ? rgb(104, 74, 52) : n > 0.88 ? rgb(150, 108, 72) : row % 2 ? rgb(176, 132, 90) : rgb(166, 122, 82) }
  return was
}
/** What it takes for each kind of ground to look like that. */
const CHANGES: Record<string, string> = { f: 'axes', d: 'wells', g: 'tracks', '.': 'rafts' }
/** The points of the drawing that belong to each cell. */
const POINTS: number[][] = LAND.map(() => [])
/** Draws some rows of the world. Called in spare moments long before it is needed. */
export function prepare(rows: number) {
  for (let k = 0; k < rows && drawn < FH; k++, drawn++) for (let x = 0; x < FW; x++) {
    const y = drawn, o = y * FW + x, n = hash(x, y)
    // Bend the grid a little so coasts and borders are not straight.
    const u = x / F + (noise(x / 8, y / 8) - 0.5) * 1.5, v = y / F + (noise(x / 8 + 90, y / 8) - 0.5) * 1.5
    const c = Math.max(0, Math.min(ROWS - 1, Math.floor(v))) * COLS + Math.max(0, Math.min(COLS - 1, Math.floor(u)))
    CELL[o] = c
    POINTS[c].push(o)
    const g = GROUND[LAND[c]], d = LAND[c] === '.' ? (n > 0.98 ? 16 : 0) : n > 0.9 ? 12 : n < 0.12 ? -12 : 0
    COLOR[o] = rgb(g[0] + d, g[1] + d, g[2] + d)
    FAR[o] = LAND[c] === '.' ? COLOR[o] : rgb(...([0, 1, 2].map((k) => Math.round((g[k] + d) * 0.52 + [40, 62, 84][k] * 0.48)) as [number, number, number]))
    NEW[o] = after(LAND[c], x, y, n, COLOR[o], Math.hypot(u - Math.floor(u) - 0.5, v - Math.floor(v) - 0.5), hash(c, 9))
    GRAIN[o] = 4 + Math.floor((n * 0.6 + noise(x / 7, y / 7) * 0.4) * 94)
    // Wool, with a dark face here and there.
    const bump = hash(x >> 1, y >> 1)
    WOOL[o] = bump > 0.93 && !(x & 1) && !(y & 1) ? rgb(52, 46, 62) : bump < 0.22 ? rgb(214, 212, 222) : rgb(244, 242, 236)
  }
  return drawn >= FH
}
/** Where one continent ends and another begins on land: a fence, until the flock is allowed over it. */
const BORDERS = LAND.flatMap((_, i) => [1, COLS].map((d) => [i, i + d] as const)).filter(([a, b]) => b < LAND.length && (b !== a + 1 || b % COLS) && CONT[a] >= 0 && CONT[b] >= 0 && CONT[a] !== CONT[b] && CONT[a] + CONT[b] > 1)
/** The middle of each continent, for its sign. */
const MIDDLE = PLACES.map((_, c) => {
  const all = LAND.map((_, i) => i).filter((i) => CONT[i] === c && LAND[i] !== 'i'), x = all.reduce((t, i) => t + (i % COLS), 0) / all.length, y = all.reduce((t, i) => t + Math.floor(i / COLS), 0) / all.length
  const free = (i: number) => Math.min(...[...CITIES.keys()].map((k) => Math.hypot((k % COLS) - (i % COLS), Math.floor(k / COLS) - Math.floor(i / COLS)))) < 3 ? 5 : 0
  return all.reduce((b, i) => (Math.hypot((i % COLS) - x, Math.floor(i / COLS) - y) + free(i) < Math.hypot((b % COLS) - x, Math.floor(b / COLS) - y) + free(b) ? i : b))
})

/** The first and last column and row of each continent, leaving out the far ice. */
const EXTENT = PLACES.map((_, c) => {
  const all = LAND.map((_, i) => i).filter((i) => CONT[i] === c && LAND[i] !== 'i'), xs = all.map((i) => i % COLS), ys = all.map((i) => Math.floor(i / COLS))
  return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
})

const STEPS = 4
/**
 * The flock from close by. The same picture is kept in four moments, each sheep at its own point of the same small
 * shuffle, and shown one after another. That way thousands of them move for the price of one drawing a frame.
 */
class Herd {
  private shots = Array.from({ length: STEPS }, () => ({ layer: new Layer(), key: '', at: { x: 0, y: 0, scale: 1 } as At, image: null as HTMLCanvasElement | null }))
  private job: Job | null = null
  forget() { this.job = null; for (const s of this.shots) { s.key = ''; s.image = null } }
  get up() { return this.shots.every((s) => s.image) }
  update(key: string, at: At, paint: (layer: Layer, step: number) => Job) {
    if (!this.job) {
      const step = this.shots.findIndex((s) => s.key !== key)
      if (step < 0) return
      const shot = this.shots[step], where = { ...at }
      this.job = (function* () { yield* paint(shot.layer, step); shot.image = shot.layer.done(); shot.key = key; shot.at = where })()
    }
    const end = performance.now() + (this.up ? 1.5 : 6)
    do if (this.job.next().done) { this.job = null; return } while (performance.now() < end)
  }
  draw(ctx: CanvasRenderingContext2D, now: At, step: number) {
    const { image, at } = this.shots[step % STEPS]
    if (image) project(ctx, now, image, at, image.width, image.height)
  }
}

const TURNS = 72, BEATS = new Map<number, number[]>()
/** How far from its city a dog runs at some angle: a circle, drawn in wherever the sea is in the way. */
function beat(city: number, angle: number) {
  let way = BEATS.get(city)
  if (!way) {
    const x = city % COLS, y = Math.floor(city / COLS), near = (list: number[], i: number) => [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((d) => list[(i + d + TURNS) % TURNS])
    const free = Array.from({ length: TURNS }, (_, i) => {
      const a = (i / TURNS) * Math.PI * 2
      let r = 0
      while (r < BARK * 0.75 && !sea(x + Math.cos(a) * (r + 0.7), y + Math.sin(a) * (r + 0.7))) r += 0.1
      return r
    })
    const least = free.map((_, i) => Math.min(...near(free, i)))
    way = least.map((_, i) => near(least, i).reduce((a, b) => a + b) / 9)
    BEATS.set(city, way)
  }
  const at = (((angle / Math.PI / 2) % 1) + 1) % 1 * TURNS, i = Math.floor(at) % TURNS
  return way[i] + (way[(i + 1) % TURNS] - way[i]) * (at - Math.floor(at))
}

/** Wool in the dark, over those who are asleep. */
const dim = (c: number) => (0xff000000 | (Math.round(((c >> 16) & 255) * 0.72) << 16) | (Math.round(((c >> 8) & 255) * 0.52) << 8) | Math.round((c & 255) * 0.48)) >>> 0

export class PlanetView implements View<Planet> {
  hint = 'Push the flock forward'
  private s!: Planet
  private ctx: CanvasRenderingContext2D
  private canvas: HTMLCanvasElement
  private onMove: (ok: boolean, why?: string) => void
  private cam = new Camera(5)
  private dogs: [number, number][] = [] // where they were last drawn
  private ways = new WeakMap<Sail, Route>()
  private chosen = -1
  private touch = false
  private way: { cell: number; at: number; to: number[] | null } = { cell: -1, at: 0, to: null }
  private strays: { from: number; to: number; k: number }[] = [] // a few that walk about on their own
  private world = document.createElement('canvas') // the whole map with its wool, repainted cell by cell
  private bare = document.createElement('canvas') // the same without any
  private pixels: ImageData | null = null
  private plain: ImageData | null = null
  private had = new Int16Array(LAND.length) // how covered each cell was when it was last painted, and in which colors
  private next = 0
  private changes = 0
  private pending = false
  private band = 0 // bands of the picture still to be sent up
  private wait = 0
  private herd = new Herd() // sheep seen from close by
  private space = document.createElement('canvas')
  private W = 0
  private H = 0
  private cw = 1
  private ch = 1
  private ox = 0
  private oy = 0
  private clock = 0
  private mouse: { x: number; y: number } | null = null

  constructor(canvas: HTMLCanvasElement, onMove: (ok: boolean, why?: string) => void) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
    this.onMove = onMove
  }
  load(s: Planet) { this.s = s; this.W = 0; this.pixels = null; this.herd.forget(); this.strays = []; this.guides.clear(); this.mouse = this.finger = this.sent = null; this.chosen = -1; this.scene = ''; this.cam.reset() }

  // cw and ch are the size of a cell when the whole world fits. On a tall screen that leaves sky above and below it.
  private px(i: number) { return this.cam.X(this.ox + ((i % COLS) + 0.5) * this.cw) }
  private py(i: number) { return this.cam.Y(this.oy + (Math.floor(i / COLS) + 0.5) * this.ch) }
  /** Map column and row, with fractions, at a screen pixel. */
  private uv(sx: number, sy: number) {
    const [x, y] = this.cam.back(sx, sy)
    return [(x - this.ox) / this.cw, (y - this.oy) / this.ch]
  }
  /** On the last night: how awake each place is. Whoever is not lies down where they are. */
  up: number[] | null = null
  whereIs(i: number): [number, number] { return [this.px(i), this.py(i)] }
  nodeAt(x: number, y: number) { return this.under(x, y) }
  pan(dx: number, dy: number) { this.settled = true; this.finger = null; this.cam.pan(dx, dy) }
  zoom(by: number, x: number, y: number) { this.settled = true; this.finger = null; this.cam.by(by, x, y) }
  private scene = ''
  private settled = false
  /** Looks at the continent being fought over, and at the whole world when there is something to choose. It lets go once the player moves the map. */
  private follow(dt: number) {
    const { s, cam } = this, c = s.opened[s.opened.length - 1], scene = choosing(s) || won(s, c) || s.sails.length ? 'world' : `c${c}`, first = !this.scene
    if (scene !== this.scene) { this.scene = scene; this.settled = false }
    if (this.settled) return
    let zoom = 1, x = this.W / 2, y = this.H / 2
    if (scene !== 'world') {
      const [u0, u1, v0, v1] = EXTENT[c], ends = [[u0, v0], [u1, v1]].map(([u, v]) => [this.ox + (u + 0.5) * this.cw, this.oy + (v + 0.5) * this.ch])
      x = (ends[0][0] + ends[1][0]) / 2; y = (ends[0][1] + ends[1][1]) / 2
      zoom = Math.max(1, Math.min(Math.max(2.6, 7 / this.cw), this.W / (Math.abs(ends[0][0] - ends[1][0]) + 4 * this.cw), this.H / (Math.abs(ends[0][1] - ends[1][1]) + 4 * this.cw)))
    }
    this.settled = cam.towards(zoom, x, y, first ? 1 : 1 - Math.exp(-dt * 2.5))
  }

  /** A finger that is down and has not moved the map: letting go would push the flock there. */
  private finger: { x: number; y: number } | null = null
  /** The last push sent by touch, marked until it arrives. */
  private sent: { way: number[]; move: Planet['moves'][number] } | null = null
  /** Where a push from this point of the screen would take the flock, or null. */
  private aim(x: number, y: number) {
    const { way, s } = this, cell = this.under(x, y)
    if (way.cell === cell && this.clock - way.at < 0.15) return way.to
    let to: number[] | null = null
    if (cell >= 0 && ((CONT[cell] < 0 && !has(s, 'rafts')) || s.cover[cell] < 60)) {
      to = aim(s, cell)
      // A finger is wider than a cell on a small screen, so the closest one counts.
      const reach = Math.max(1, Math.ceil(6 / this.cw / this.cam.zoom)), near = to ? [] : RING[cell].concat(reach > 1 ? RING[cell].flatMap((i) => RING[i]) : [])
      for (const i of near) if ((to = aim(s, i))) break
    }
    this.way = { cell, at: this.clock, to }
    return to
  }
  private under(x: number, y: number) {
    const [cx, cy] = this.uv(x, y).map(Math.floor)
    return cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS ? -1 : cy * COLS + cx
  }

  pointer(type: 'move' | 'down' | 'up' | 'leave', x: number, y: number, touch: boolean) {
    if (type === 'leave') { this.mouse = null; return }
    this.touch = touch
    this.mouse = touch ? null : { x: x / PIXEL, y: y / PIXEL }
    if (type === 'down' || type === 'up') this.finger = touch && type === 'down' && this.chosen < 0 ? { x: x / PIXEL, y: y / PIXEL } : null
  }
  /** How wide a sheep is. Everything that lives on the map is sized against it, at any zoom. */
  private get wide() { return Math.max(7, Math.round(this.cw * this.cam.zoom * 1.2)) }
  private get life() { return this.wide / 7 }
  /** The same for cities. A small screen starts with a smaller drawing. */
  private get grown() { return handheld(this.W, this.H) ? Math.max(1, 0.8 * Math.sqrt(this.cam.zoom)) : this.cw >= 3 ? this.life : this.cam.zoom * (this.cw * this.cam.zoom >= 3 ? 5 / 9 : 1) }
  private city(x: number, y: number) {
    const all = [...CITIES.keys()]
    return all[nearest(all.length, (this.touch ? 8 : 6) * Math.max(1, this.grown), (k) => Math.hypot(this.px(all[k]) - x, this.py(all[k]) - 2 - y))] ?? -1
  }
  /** With a mouse a click on a city storms it, since pointing has said the rest. By touch it opens. */
  tap(x: number, y: number) {
    const c = this.city(x / PIXEL, y / PIXEL), { s } = this
    if (c >= 0 && !s.quiet.includes(c)) {
      if (this.touch) return `city${c}`
      this.attack(c)
      return null
    }
    const way = this.aim(x / PIXEL, y / PIXEL)
    this.way.cell = -1
    if (way) {
      const ok = push(s, way[way.length - 1])
      this.onMove(ok)
      this.sent = ok && this.touch ? { way, move: s.moves[s.moves.length - 1] } : null
    }
    return null
  }
  choose(id: string | null) { this.chosen = id ? Number(id.slice(4)) : -1 }
  private wave = new Wave()
  /** On the ground it changes, at a city, or at the edge of the flock. */
  bought(id: string) {
    const { s, W, H } = this, inside = (i: number) => { const x = this.px(i), y = this.py(i); return x > 9 && y > 9 && x < W - 9 && y < H - 9 }
    if (!W || id.startsWith('cont')) return null
    const land = Object.keys(NEEDS).find((k) => NEEDS[k][1] === id), all = LAND.map((_, i) => i).filter(inside)
    const i = land ? all.find((i) => LAND[i] === land && RING[i].some((j) => s.cover[j] > 0)) ?? all.find((i) => LAND[i] === land) : id === 'loom' ? s.quiet.find(inside) : id === 'bells' ? [...CITIES.keys()].find((i) => guarded(i) && inside(i)) : all.filter((i) => s.cover[i] >= 60)[Math.floor(all.length / 90)]
    const x = i === undefined ? W / 2 : this.px(i), y = i === undefined ? H / 2 : this.py(i)
    this.wave.start(x, y)
    return { x: x * PIXEL, y: y * PIXEL }
  }
  private attack(i: number) {
    const { s } = this, ok = storm(s, i)
    this.onMove(ok, ok ? undefined : this.missing(i) ?? undefined)
  }
  /** Why a city cannot be stormed yet. */
  private missing(i: number) {
    const { s } = this, c = CONT[i]
    if (s.raids.some((r) => r.city === i)) return null
    if (!s.opened.includes(c)) return choosing(s) ? 'Send a boat here first' : 'Win the continent you are on first'
    if (!atGates(s, i)) return 'The flock has not reached its walls'
    const less = price(s, i) - ready(s, i)
    return less > 0 ? fill('{n} more sheep needed on this continent', { n: fmt(Math.ceil(less)) }) : null
  }
  private about(i: number): Row[] {
    // A city by itself gives little. What counts is the last one.
    const { s } = this, c = CONT[i], place = fill(PLACES[c], {})
    return [CITIES.get(i)!, ...(guarded(i) ? ['Its dogs slow the flock down nearby'] : []), ['Costs', fill('{n} sheep', { n: fmt(price(s, i)) })], ...(s.opened.includes(CONT[i]) ? [['Ready to go', fill('{n} sheep', { n: fmt(ready(s, i)) })] as Row] : []),
      [fill('Cities left in {place}', { place }), String(citiesOf(c).filter((k) => !s.quiet.includes(k)).length)], fill('Once {place} is yours: {gift}', { place, gift: fill(GIFTS[c], {}) })]
  }
  card(id: string): Card {
    if (!id.startsWith('city')) return { rows: [] }
    const i = Number(id.slice(4)), { s } = this
    if (s.raids.some((r) => r.city === i)) return { rows: [CITIES.get(i)!, 'The flock is on its way in'] }
    if (s.quiet.includes(i)) return { rows: [CITIES.get(i)!, 'Nobody is left'] }
    const why = this.missing(i)
    return { rows: this.about(i), choices: [{ icon: 'sheep', name: 'Storm the city', note: why ? fill(why, {}) : '', on: false, off: !!why, act: () => this.attack(i) }] }
  }
  /** Storms whatever city it can well afford before pushing on. */
  help() {
    const { s } = this, i = target(s).find((i) => canStorm(s, i))
    if (i !== undefined && ready(s, i) > price(s, i) * 1.2) storm(s, i)
    if (s.pushes >= 1) this.key()
  }
  key() { const i = forward(this.s); if (i >= 0) this.onMove(push(this.s, i)) }

  spot(id: string): Spot | null {
    const n = Number(id.slice(4)), i = id === 'home0' ? HOME : id.startsWith('city') ? n : id.startsWith('cont') ? MIDDLE[n] : -1
    return i >= 0 && this.W ? { x: this.px(i) * PIXEL, y: this.py(i) * PIXEL, dx: 0, dy: 0 } : null
  }

  look() {
    const { mouse, s } = this
    if (!mouse || this.chosen >= 0) return null
    const i = this.under(mouse.x, mouse.y)
    if (i < 0) return null
    let rows: Row[] | null = null
    const c = CONT[i], city = this.city(mouse.x, mouse.y), way = this.aim(mouse.x, mouse.y)
    if (city >= 0 && s.raids.some((r) => r.city === city)) rows = [CITIES.get(city)!, 'The flock is on its way in']
    else if (city >= 0) rows = s.quiet.includes(city) ? [CITIES.get(city)!, 'Nobody is left'] : [...this.about(city), this.missing(city) ?? 'A click storms it']
    else if (this.dogs.some(([x, y]) => Math.hypot(x - mouse.x, y - mouse.y) < 5 * this.life)) rows = ['Sheepdogs', 'They slow the flock down around their city, until you take it']
    else if (c >= 0 && !s.opened.includes(c)) rows = [PLACES[c], fill('Once it is yours: {gift}', { gift: fill(GIFTS[c], {}) }), ...(choosing(s) ? [] : ['Win the continent you are on first'])]
    else if (LAND[i] !== '.' && s.cover[i] < 1 && !open(s, i)) rows = [NEEDS[LAND[i]][0], NEEDS[LAND[i]][2]]
    else if (way && s.pushes >= 1 && s.time < 90) rows = ['A click pushes the flock this way']
    return rows && { rows, x: mouse.x * PIXEL, y: (mouse.y - 6) * PIXEL }
  }

  private measure(W: number, H: number) {
    prepare(FH)
    this.W = W; this.H = H
    this.cw = W / COLS
    this.ch = Math.min(H / ROWS, this.cw * 1.35)
    this.ox = 0; this.oy = (H - this.ch * ROWS) / 2
    this.cam.max = handheld(W, H) ? 9 : 5
    this.cam.size(W, H, (this.ch * ROWS) / H)
    const { space } = this, g = (space.width = W, space.height = H, space.getContext('2d')!)
    g.fillStyle = '#161c3a'; g.fillRect(0, 0, W, H); g.fillStyle = '#d4daf8'
    for (let k = 0; k < W * H * 0.006; k++) g.fillRect(Math.floor(hash(k, 1) * W), Math.floor(hash(k, 2) * H), 1, 1)
  }

  /** Repaints the cells whose wool has grown or gone, for as long as there is time. */
  private paint() {
    const { world, had, s } = this, N = LAND.length
    this.far = PLACES.map((_, c) => !s.opened.includes(c)); this.renewed = new Set(Object.keys(CHANGES).filter((land) => has(s, CHANGES[land])))
    if (!this.pixels) {
      world.width = this.bare.width = FW; world.height = this.bare.height = FH
      this.pixels = new ImageData(FW, FH); this.plain = new ImageData(FW, FH)
      had.fill(-1)
      for (let c = 0; c < N; c++) this.cell(c)
      world.getContext('2d')!.putImageData(this.pixels, 0, 0)
      this.bare.getContext('2d')!.putImageData(this.plain, 0, 0)
      return
    }
    const end = performance.now() + 1.5
    let changed = false
    for (let k = 0; k < N; k++) {
      const c = this.next = (this.next + 1) % N
      if (had[c] === this.state(c)) continue
      this.cell(c); changed = true
      if (performance.now() > end) break
    }
    if (changed) this.pending = true
    // Sent up in bands, one a frame.
    if (this.band) { const h = Math.ceil(FH / 6); for (const [c, px] of [[world, this.pixels], [this.bare, this.plain!]] as const) c.getContext('2d')!.putImageData(px, 0, 0, 0, (6 - this.band) * h, FW, h); if (!--this.band) this.changes++; return }
    // The picture goes up every few frames, and never leaves the last change behind.
    if (!this.pending || ++this.wait < 4) return
    this.pending = false; this.wait = 0; this.band = 6
  }
  private out(c: number) { return !!this.up && this.up[c] < 1 }
  /** Which continents nobody has sailed to, and which kinds of land look different by now. Asked once a frame, not once a cell. */
  private far: boolean[] = []
  private renewed = new Set<string>()
  /** Everything that decides how a cell looks, in one number. */
  private state(c: number) {
    const { s } = this, far = CONT[c] >= 0 && this.far[CONT[c]], changed = !far && this.renewed.has(LAND[c]) && (LAND[c] !== '.' || s.cover[c] > 0)
    return Math.floor(s.cover[c]) + (far ? 256 : changed ? 128 : 0) + (this.out(c) ? 512 : 0)
  }
  private cell(c: number) {
    const look = this.had[c] = this.state(c), cover = look & 127, from = look & 256 ? FAR : look & 128 ? NEW : COLOR
    const px = new Uint32Array(this.pixels!.data.buffer), plain = new Uint32Array(this.plain!.data.buffer)
    for (const o of POINTS[c]) { plain[o] = from[o]; px[o] = cover < GRAIN[o] ? from[o] : look & 512 ? dim(WOOL[o]) : WOOL[o] }
  }
  /** One sheep of the crowd, dressed for where it stands. */
  private one(c: number, pose: number, look: string) {
    const { s, wide } = this
    let img = sheep(wide, 3, pose, look, false)
    if (LAND[c] === 'i' && has(s, 'coats')) img = coated(img)
    if (this.out(c)) return lying(img)
    return has(s, 'hooves') ? leggy(img) : img
  }
  /** From close by the wool turns into sheep, here at one step of their shuffle. */
  private *paintHerd(layer: Layer, side: number, step: number): Job {
    const { s, W, H, wide } = this, spots: [number, number, number][] = [], piled = won(s, SOUTH), hop = Math.max(1, Math.round(this.life * 0.8))
    layer.clear(W, H)
    for (let c = 0; c < LAND.length; c++) {
      const x = this.px(c), y = this.py(c)
      if (s.cover[c] > 0 && x > -side * 2 && y > -side * 2 && x < W + side * 2 && y < H + side * 2) spots.push([x, y, c])
    }
    yield
    for (let i = 0; i < spots.length; i++) {
      const [x, y, c] = spots[i]
      // One for each patch, some of them early and some late, so that a flock moves in by ones and twos.
      for (let k = 0; k < (piled && hash(c, 8) > 0.5 ? 2 : 1); k++) if (s.cover[c] > hash(c, 3 + k * 20) * 55) {
        const f = this.out(c) ? 0 : (step + Math.floor(hash(c, 6 + k) * STEPS)) % STEPS, left = hash(c, 5 + k) > 0.4, img = this.one(c, f % 2, f === 2 && hash(c, 11) > 0.8 ? 'f' : left ? 'r' : 'l')
        layer.stamp(img, Math.round(x + (hash(c, 1 + k * 30) - 0.5) * side * 0.7 - wide / 2) + (f > 1 ? hop : 0) * (left ? 1 : -1), Math.round(y + (hash(c, 2 + k * 30) - 0.5) * side * 0.6 - img.height / 2) - (f % 2 ? hop : 0))
      }
      if (i % 48 === 47) yield
    }
  }
  private paintWorld(ctx: CanvasRenderingContext2D) {
    const { cam, W, H } = this, side = this.cw * cam.zoom, near = side >= 4.5, u = side / F, v = (this.ch * cam.zoom) / F
    if (near) {
      const [x, y] = cam.back(W / 2, H / 2), at = { x, y, scale: cam.zoom }
      this.herd.update([W, H, x.toFixed(2), y.toFixed(2), cam.zoom.toFixed(3), this.changes].join(), at, (layer, step) => this.paintHerd(layer, side, step))
    } else this.herd.forget()
    ctx.drawImage(this.space, 0, 0)
    ctx.imageSmoothingEnabled = false
    ctx.save()
    ctx.setTransform(u, 0, 0, v, cam.X(this.ox), cam.Y(this.oy))
    ctx.drawImage(near && this.herd.up ? this.bare : this.world, 0, 0)
    ctx.restore()
    if (near && this.herd.up) { const [x, y] = cam.back(W / 2, H / 2); this.herd.draw(ctx, { x, y, scale: cam.zoom }, Math.floor(this.clock / 0.32)) }
  }

  frame(dt: number) {
    const [W, H] = fit(this.canvas)
    if (!W || !H) return
    if (W !== this.W || H !== this.H) this.measure(W, H)
    this.clock += dt
    this.follow(dt)
    this.paint()
    const { ctx, s } = this
    this.paintWorld(ctx)
    const t = planet.sheep(s) / FULL, dusk = s.day === 3 ? 0.45 + 0.55 * t ** 0.7 : 0.6

    const dot = (x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h) }
    const lights: [number, number][] = []
    const z = this.grown
    this.dogs.length = 0
    this.fences(dot)
    this.wander(dt)
    for (const i of CITIES.keys()) {
      const under = s.raids.find((r) => r.city === i), fallen = s.quiet.includes(i), shake = under && under.left < RAID_SECONDS * 0.6 ? (Math.floor(this.clock * 24) % 2 ? 1 : -1) : 0
      const x = Math.round(this.px(i)) + shake, y = Math.round(this.py(i))
      const part = (dx: number, dy: number, w: number, h: number, c: string) => { const l = Math.round(dx * z), t = Math.round(dy * z); dot(x + l, y + t, Math.round((dx + w) * z) - l, Math.round((dy + h) * z) - t, c) }
      const flag = fallen ? '#f7f4ea' : '#d9483b', far = !s.opened.includes(CONT[i])
      // Dogs run circles round their city for as long as it stands, and never get their feet wet.
      if (guarded(i) && !fallen && !has(s, 'bells')) for (let k = 0; k < 3; k++) {
        const a = this.clock * 0.9 + (k * Math.PI * 2) / 3 + i, r = beat(i, a), du = Math.cos(a) * r * this.cw * this.cam.zoom, dv = Math.sin(a) * r * this.ch * this.cam.zoom
        const left = Math.sin(a) > 0, cx = x + Math.round(du), cy = y + Math.round(dv)
        const img = dog(Math.round(8 * this.life), Math.floor(this.clock * 8 + k) % 2, left)
        ctx.drawImage(img, cx - (img.width >> 1), cy - (img.height >> 1))
        this.dogs.push([cx, cy])
      }
      part(-2, -9, 1, 4, '#2a2536'); part(-1, -9, 3, 2, flag)
      if (fallen) {
        // Nobody home, and wool on the roofs. With looms, the chimneys smoke again.
        if (this.cw * this.cam.zoom < 3) { part(-2, -2, 5, 4, '#5a5c70'); part(-1, -4, 1, 5, '#a9acbf'); part(1, -2, 1, 3, '#8d90a5'); part(-2, -4, 3, 1, '#f7f4ea'); part(0, -3, 3, 1, '#f7f4ea'); continue }
        part(-4, -3, 9, 6, '#5a5c70'); part(-3, -5, 2, 7, '#8d90a5'); part(0, -6, 2, 8, '#a9acbf'); part(3, -4, 1, 6, '#8d90a5')
        part(-4, -6, 4, 2, '#f7f4ea'); part(-1, -8, 4, 3, '#f7f4ea'); part(2, -5, 3, 2, '#e4e1e6')
        // With looms the lights are on again. Nobody says who turned them on.
        if (has(s, 'loom')) lights.push([x - 3 * z, y - 2 * z], [x, y - 4 * z], [x + z, y - z], [x + 3 * z, y - 2 * z])
        if (has(s, 'loom')) for (let k = 0; k < 3; k++) { const f = (this.clock * 0.4 + k / 3 + hash(i, 4)) % 1; ctx.globalAlpha = 0.6 * (1 - f); part(1 + f * 5, -9 - f * 9, 2 + f * 2, 2 + f, '#d9d6e2'); ctx.globalAlpha = 1 }
        continue
      }
      if (!far && !under && !(handheld(W, H) && this.cw * this.cam.zoom < 2)) this.gauge(i, x, y, dot)
      if (this.cw * this.cam.zoom < 3) { part(-2, -2, 5, 4, '#3f4152'); part(-1, -3, 1, 4, '#a9acbf'); part(1, -2, 1, 3, '#8d90a5'); lights.push([x + -1 * z, y + -2 * z], [x + 1 * z, y + 0 * z]); continue }
      part(-4, -3, 9, 6, '#3f4152')
      part(-3, -5, 2, 7, '#8d90a5'); part(0, -6, 2, 8, '#a9acbf'); part(3, -4, 1, 6, '#8d90a5')
      if (z >= 2) {
        // Close enough to see the windows.
        const pane = Math.round(z * 0.45)
        for (const [l, t, w, h] of [[-3, -5, 2, 7], [0, -6, 2, 8], [3, -4, 1, 6]]) for (let r = 0; r < h; r++) for (let q = 0; q < w; q++) {
          const at: [number, number] = [x + (l + q + 0.28) * z, y + (t + r + 0.3) * z]
          if (hash(i + q * 7 + l, r) > 0.62) lights.push(at); else dot(...at, pane, pane, '#565a73')
        }
        continue
      }
      lights.push([x + -3 * z, y + -4 * z], [x + 0 * z, y + -5 * z], [x + 1 * z, y + -2 * z], [x + 3 * z, y + -2 * z])
    }
    this.crowds()
    this.leaders(dt)
    for (const v of s.sails) {
      let way = this.ways.get(v)
      if (!way) this.ways.set(v, (way = route(v.from, v.to)))
      // A whole fleet, one behind another.
      for (let n = Math.min(5, 1 + Math.floor(way.long[way.long.length - 1] / 4)); n >= 0; n--) {
        const k = (1 - v.left / v.long) * 1.25 - n * 0.05
        if (k <= 0 || k >= 1) continue
        const p = along(way, k), left = p.du < 0, off = ((n * 7) % 5 - 2) * 2 * this.life
        const x = this.cam.X(this.ox + (p.u + 0.5) * this.cw), y = this.cam.Y(this.oy + (p.v + 0.5) * this.ch) + off
        if (p.wet) { this.boat(x, y, left, this.life); continue }
        // Ashore, they walk.
        const { wide } = this, step = Math.floor(this.clock * 8 + n) % 2
        for (let j = 0; j < 2; j++) { const img = this.one(HOME, step, left ? 'l' : 'r'); ctx.drawImage(img, Math.round(x + (j - 0.5) * wide * 0.8 - wide / 2), Math.round(y - img.height / 2) - step) }
      }
    }
    this.wave.step(dt, W, H); this.wave.draw(ctx)
    tint(ctx, daylight(dusk))
    for (const [x, y] of lights) dot(x, y, Math.max(1, Math.round(z * 0.45)), Math.max(1, Math.round(z * 0.45)), '#ffd766')

    if (this.up) return
    // Pushes to spare, bottom left.
    const [w, gap, up] = handheld(W, H) ? [9, 13, 20] : [13, 18, 24]
    for (let k = 0; k < MAX_PUSHES; k++) {
      const full = Math.max(0, Math.min(1, s.pushes - k)), img = sheep(w, 3, 0, 'r', false), x = 6 + k * gap, y = H - up
      ctx.globalAlpha = full >= 1 ? 1 : 0.35
      ctx.drawImage(img, x, y)
      ctx.globalAlpha = 1
      if (full < 1) dot(x, y + w - 1, Math.round(w * full), 1, '#f7c531')
    }
    const at = this.mouse ?? this.finger, way = at && s.pushes >= 1 && this.city(at.x, at.y) < 0 ? this.aim(at.x, at.y) : null
    if (this.sent && !s.moves.includes(this.sent.move)) this.sent = null
    if (way) this.bound(way, dot); else if (this.sent) this.bound(this.sent.way, dot)
  }
  /** The way they will take, and the corners of where they end up. */
  private bound(way: number[], dot: (x: number, y: number, w: number, h: number, c: string) => void) {
    const cells = has(this.s, 'shove') ? 3 : 1, w = Math.max(5, this.cw * this.cam.zoom * cells), h = Math.max(5, this.ch * this.cam.zoom * cells)
    const n = Math.max(1, Math.round(this.life * 0.6)), c = way[way.length - 1], l = Math.round(this.px(c) - w / 2), r = Math.round(this.px(c) + w / 2), t = Math.round(this.py(c) - h / 2), b = Math.round(this.py(c) + h / 2), a = Math.max(n + 1, Math.round(Math.min(w, h) * 0.3))
    for (const i of way.slice(0, -1)) dot(this.px(i) - n / 2, this.py(i) - n / 2, n, n, '#fff')
    for (const x of [l - n, r]) for (const y of [t - n, b]) {
      dot(x < l ? x : r + n - a, y, a, n, '#fff'); dot(x, y < t ? y : b + n - a, n, a, '#fff')
    }
  }

  /** How close the flock is to being able to pay for a city. Full, a sheep jumps up and down in front of it. */
  private gauge(i: number, x: number, y: number, dot: (x: number, y: number, w: number, h: number, c: string) => void) {
    if (this.up) return
    const { s, life } = this, w = Math.round(Math.min(11 * life, 10 * this.grown)), h = Math.max(1, Math.round(this.grown)), top = y + Math.round(4.5 * this.grown), k = Math.min(1, ready(s, i) / price(s, i)), can = k >= 1 && canStorm(s, i)
    dot(x - w / 2 - 1, top - 1, w + 2, h + 2, '#2a2536'); dot(x - w / 2, top, Math.round(w * k), h, can ? '#8ac45f' : '#f7c531')
    if (can) { const hop = Math.abs(Math.sin(this.clock * 5)) * 3 * life, img = sheep(Math.round(9 * life), 3, 0, 'f', false); this.ctx.drawImage(img, Math.round(x - img.width / 2), Math.round(y - 11 * this.grown - img.height - hop)) }
  }
  private fences(dot: (x: number, y: number, w: number, h: number, c: string) => void) {
    const { s } = this, z = Math.max(1, Math.round(this.life))
    for (const [a, b] of BORDERS) {
      if (s.opened.includes(CONT[a]) === s.opened.includes(CONT[b])) continue
      const ax = this.px(a), ay = this.py(a), bx = this.px(b), by = this.py(b), x = Math.round((ax + bx) / 2), y = Math.round((ay + by) / 2), up = Math.abs(ax - bx) > Math.abs(ay - by)
      const long = Math.round((up ? this.ch : this.cw) * this.cam.zoom)
      if (up) { dot(x, y - long / 2, z, long, '#e0ac6a'); dot(x - z, y - long / 2, z * 3, z, '#8c5a34') }
      else { dot(x - long / 2, y - z * 2, long, z, '#e0ac6a'); dot(x - long / 2, y, long, z, '#c98f4e'); dot(x - long / 2, y - z * 3, z, z * 5, '#8c5a34') }
    }
  }
  /** A few leave their place and walk over to another. */
  private wander(dt: number) {
    const { s, strays, ctx, wide, W, H } = this, most = this.cw * this.cam.zoom >= 5.5 ? 46 : 26
    for (let t = 0; t < 3 && strays.length < most; t++) {
      const from = Math.floor(Math.random() * LAND.length)
      if (s.cover[from] < 60 || this.out(from)) continue
      const x = this.px(from), y = this.py(from), list = RING[from].flatMap((i) => RING[i]).filter((i) => s.cover[i] >= 60 && !this.out(i))
      if (x > 0 && y > 0 && x < W && y < H && list.length) strays.push({ from, to: list[Math.floor(Math.random() * list.length)], k: 0 })
    }
    this.strays = strays.filter((o) => (o.k += dt / 2.6) < 1 && Math.abs((o.from % COLS) - (o.to % COLS)) < 9)
    for (const o of this.strays) {
      const x = this.px(o.from) + (this.px(o.to) - this.px(o.from)) * o.k, y = this.py(o.from) + (this.py(o.to) - this.py(o.from)) * o.k, step = Math.floor(o.k * 18) % 2
      const img = this.one(o.k < 0.5 ? o.from : o.to, step, this.px(o.to) < this.px(o.from) ? 'l' : 'r')
      ctx.drawImage(img, Math.round(x - wide / 2), Math.round(y - img.height / 2) - step)
    }
  }
  /** Sheep on the run: pushed forward, or into a city. */
  private crowds() {
    const { s, ctx, wide } = this
    const run = (a: number, b: number, k: number, n: number, dx = 0, dy = 0) => {
      const x = this.px(a) + (this.px(b) - this.px(a)) * k + dx, y = this.py(a) + (this.py(b) - this.py(a)) * k + dy, step = Math.floor(this.clock * 14 + n) % 2, left = this.px(b) < this.px(a)
      // On a stampede they kick up dust.
      if (has(s, 'run')) { ctx.fillStyle = 'rgba(226,204,164,.55)'; const d = Math.max(1, Math.round(this.life * 1.5)); ctx.fillRect(Math.round(x + (left ? 1 : -1) * wide * 0.7), Math.round(y + wide * 0.2 - step * d), d, d) }
      const img = this.one(k < 0.5 ? a : b, step, left ? 'l' : 'r')
      ctx.drawImage(img, Math.round(x - wide / 2), Math.round(y - img.height / 2) - step * Math.max(1, Math.round(this.life)))
      return [x, y, left ? -1 : 1]
    }
    for (const m of s.moves) {
      const k = 1 - m.left / MOVE_SECONDS
      // The dogs, on their side now, are always first.
      if (has(s, 'bells')) for (let n = 0; n < 2; n++) {
        const a = m.way[0], b = m.way[1], f = Math.min(1, k * 1.7), img = dog(Math.round(8 * this.life), Math.floor(this.clock * 12 + n) % 2, this.px(b) < this.px(a))
        ctx.drawImage(img, Math.round(this.px(a) + (this.px(b) - this.px(a)) * f - img.width / 2), Math.round(this.py(a) + (this.py(b) - this.py(a)) * f - img.height / 2 + (n ? 1 : -1) * wide * 0.7))
      }
      for (let n = 0, many = Math.max(5, Math.min(12, m.way.length - 1)); n < many; n++) {
        run(m.way[0], m.way[1 + (n % (m.way.length - 1))], Math.max(0, Math.min(1, k * 1.3 - (n / many) * 0.3)), n, (hash(n, 1) - 0.5) * wide, (hash(n, 2) - 0.5) * wide)
      }
    }
    for (const r of s.raids) {
      const k = 1 - r.left / RAID_SECONDS
      r.from.forEach((from, n) => {
        const at = k * 1.5 - (n / r.from.length) * 0.5
        if (at > 0 && at < 1) run(from, r.city, at, n)
      })
      const lead = r.from[Math.floor(r.from.length / 3)], z = this.life
      if (lead !== undefined && k < 0.75) {
        if (has(s, 'rams')) { const [x, y, f] = run(lead, r.city, k / 0.75, 1), l = Math.round(13 * z), h = Math.max(1, Math.round(2.5 * z)); ctx.fillStyle = '#8c5a34'; ctx.fillRect(Math.round(x - l / 2), Math.round(y - 3 * z), l, h); ctx.fillStyle = '#9aa3b5'; ctx.fillRect(Math.round(x + (f * l) / 2 - (f < 0 ? h : 0)), Math.round(y - 3.5 * z), h, Math.round(3.5 * z)) }
        if (has(s, 'lead')) { const [x, y] = run(lead, r.city, k / 0.8, 2, 0, wide * 0.6), u = Math.max(1, Math.round(z)); ctx.fillStyle = '#4a3528'; ctx.fillRect(Math.round(x), Math.round(y - 11 * z), u, Math.round(9 * z)); ctx.fillStyle = '#d9483b'; ctx.fillRect(Math.round(x) + u, Math.round(y - 11 * z), Math.round((5 + (Math.floor(this.clock * 6) % 2)) * z), Math.round(4 * z)) }
      }
    }
  }

  /** One for each continent, never leaving it. `way` is what is left of its walk, cell by cell. */
  private guides = new Map<number, { x: number; y: number; at: number; way: number[]; left: boolean; rest: number }>()
  /** The way over ground the flock already holds. An island is one step away from the closest shore. */
  private walk(from: number, to: number) {
    const { s } = this, back = new Map([[from, -1]]), queue = [from]
    for (const i of queue) {
      if (i === to) { const way: number[] = []; for (let c = i; c !== from; c = back.get(c)!) way.unshift(c); return way }
      for (const n of [...RING[i], ...(FORDS.get(i) ?? [])]) if (!back.has(n) && CONT[n] === CONT[from] && (n === to || s.cover[n] >= 20)) { back.set(n, i); queue.push(n) }
    }
    return []
  }
  /** The bellwethers, larger than the rest. On each continent it walks to wherever the flock was sent last, or strolls about. */
  private leaders(dt: number) {
    const { s, ctx, guides } = this
    if (!has(s, 'lead') || this.up) { guides.clear(); return }
    const m = s.moves[s.moves.length - 1], w = Math.max(9, Math.round(this.wide * 1.5))
    for (const c of s.opened) {
      const home = s.base[c]
      let g = guides.get(c)
      if (!g) { if (home === undefined || !(s.cover[home] > 0)) continue; guides.set(c, g = { x: home % COLS, y: Math.floor(home / COLS), at: home, way: [], left: false, rest: 0 }) }
      const sent = m && CONT[m.way[1]] === c ? m.way[1] : -1
      if (sent >= 0 && g.way[g.way.length - 1] !== sent && g.at !== sent) { const way = this.walk(g.at, sent); if (way.length) g.way = way }
      if (!g.way.length && (g.rest -= dt) < 0) {
        g.rest = 2 + Math.random() * 4
        let to = g.at
        for (let k = 0; k < 5; k++) { const near = RING[to].filter((i) => CONT[i] === c && s.cover[i] >= 20); if (near.length) to = near[Math.floor(Math.random() * near.length)] }
        g.way = this.walk(g.at, to)
      }
      // In a hurry when it has far to go, but always over the ground.
      let left = dt * (sent >= 0 || g.way.length > 6 ? Math.max(9, g.way.length * 1.6) : 4), aboard = false
      while (g.way.length && left > 0) {
        const to = g.way[0], dx = (to % COLS) - g.x, dy = Math.floor(to / COLS) - g.y, d = Math.hypot(dx, dy)
        // Off one edge of the map and in at the other.
        if (Math.abs(dx) > COLS / 2) { g.x = to % COLS; g.y = Math.floor(to / COLS); g.at = to; g.way.shift(); continue }
        aboard = !RING[g.at].includes(to) && to !== g.at
        if (dx) g.left = dx < 0
        const v = aboard ? Math.min(left, dt * 7) : left
        if (d <= v) { g.x += dx; g.y += dy; g.at = to; g.way.shift(); left -= d } else { g.x += (dx / d) * v; g.y += (dy / d) * v; left = 0 }
        if (aboard) break
      }
      const cx = this.cam.X(this.ox + (g.x + 0.5) * this.cw), cy = this.cam.Y(this.oy + (g.y + 0.5) * this.ch)
      if (cx < -w || cy < -w || cx > this.W + w || cy > this.H + w) continue
      if (aboard) { this.boat(cx, cy, g.left, Math.max(1, this.life)); continue }
      const step = g.way.length ? Math.floor(this.clock * 10) % 2 : 0, img = belled(sheep(w, 3, step, g.left ? 'l' : 'r', false), g.left), x = Math.round(cx - w / 2), y = Math.round(cy - img.height) - step
      ctx.fillStyle = 'rgba(28,40,48,.35)'; ctx.fillRect(x + 1, y + img.height - 1, w - 2, 2)
      ctx.drawImage(img, x, y)
      ctx.fillStyle = '#f7c531'; ctx.fillRect(x + (w >> 1) - 1, y - 4 - (Math.floor(this.clock * 3) % 2), 3, 2)
    }
  }

  private boat(x: number, y: number, left: boolean, z = 1) {
    const { ctx } = this, f = left ? -1 : 1
    x = Math.round(x); y = Math.round(y)
    const box = (dx: number, dy: number, w: number, h: number, c: string) => {
      const from = f > 0 ? dx : 1 - dx - w, l = Math.round(from * z), t = Math.round(dy * z)
      ctx.fillStyle = c; ctx.fillRect(x + l, y + t, Math.round((from + w) * z) - l, Math.round((dy + h) * z) - t)
    }
    box(-7, 0, 15, 1, '#d8c7a4'); box(-6, 1, 13, 2, '#8c4a3a'); box(-5, 3, 11, 1, '#6b3328')
    for (const d of [-5, -1, 3]) { box(d, -3, 3, 3, '#f7f4ea'); box(d + 3, -2, 1, 1, '#332d3b') }
  }
}
