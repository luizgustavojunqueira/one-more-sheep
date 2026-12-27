import { dec, fill, fmt, has, hash, nearest, noise, type Row } from './act.ts'
import { drawing } from './icons.ts'
import { astronaut, disc, dyed, lying, satellite, shaded, sheep, tall } from './sprites.ts'
import { bare, BLAST, BODIES, GIFTS, HOLE, LOOM, NEAR, NURSERY, ROLES, WEBS, canLand, catchComet, cometAt, cometWool, flight, gave, huge, jumpTo, launch, course, cargo, cargoFar, copies, leapTo, leapEvery, lost, maxLeaps, nearestFull, giant, place, probeCost, probeSees, unknown, wanting, type Space } from './space.ts'
import { FULL } from './planet.ts'
import { handheld, Camera, PIXEL, Slow, Wave, dashes, fit, strips, type Card, type Spot, type View } from './view.ts'

const SUN = BODIES.length - 1
const STARS = ['#ffe9b0', '#ffd08a', '#cfe0ff', '#ffffff', '#ffb8a0']

export class SpaceView implements View<Space> {
  hint = 'Leap to the next place'
  private s!: Space
  private ctx: CanvasRenderingContext2D
  private canvas: HTMLCanvasElement
  private onLeap: (ok: boolean, wool?: number, at?: { x: number; y: number }) => void
  private W = 0
  private H = 0
  private clock = 0
  private sky = new Slow()
  private cam = new Camera(5)
  private chosen = -1
  private done = new Set<number>() // places already full, to notice the ones that burst
  private waves: { i: number; age: number }[] = []
  private mouse: { x: number; y: number } | null = null

  constructor(canvas: HTMLCanvasElement, onLeap: (ok: boolean, wool?: number, at?: { x: number; y: number }) => void) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
    this.onLeap = onLeap
  }
  load(s: Space) { this.s = s; this.mouse = null; this.sky.forget(); this.fogKey = ''; this.balls = []; this.discs = []; this.chosen = -1; this.cam.reset(); this.free = false; this.fresh = true; this.seen() }
  /** Starts over with what is full now, so nothing old bursts again. */
  private seen() { this.level = this.s.size; this.waves = []; this.done = new Set(this.s.star.flatMap((f, i) => (f >= 1 ? [i] : []))) }
  private level = 0

  // The plane is squashed to fill whatever shape the window has.
  // On a phone it keeps the shape it has on a computer and is wider than the screen, so the player looks around it.
  private get rx() { return this.held ? this.ry * 1.7 : this.W / 2 - 14 }
  private get ry() { return this.H / 2 - 14 }
  private X(x: number) { return this.cam.X(this.W / 2 + x * this.rx) }
  private Y(y: number) { return this.cam.Y(this.H / 2 + y * this.ry) }
  /** The size of what is painted behind it all: the whole screen, even seen from the furthest away. */
  private get back() { const k = this.cam.min; return { w: Math.ceil(this.W / k), h: Math.ceil(this.H / k) } }
  /** A place on the plane, from a screen pixel. */
  private plane(x: number, y: number) { const [a, b] = this.cam.back(x, y); return [(a - this.W / 2) / this.rx, (b - this.H / 2) / this.ry] }
  /** On the last night: how awake each place is. Whoever is not lies down where they are. */
  up: number[] | null = null
  whereIs(i: number): [number, number] { const { s } = this, p = s.size ? { x: WEBS[s.size - 1].at[i][0], y: WEBS[s.size - 1].at[i][1] } : place(i, s.time); return [this.X(p.x), this.Y(p.y)] }
  pan(dx: number, dy: number) { this.free = true; this.cam.pan(dx, dy) }
  zoom(by: number, x: number, y: number) { this.free = true; this.cam.by(by, x, y) }
  private free = false // the player has moved the map, so leave it where it is
  private fresh = true
  /** On a phone, looks at what has been found so far and a little of the dark around it. */
  private follow(dt: number) {
    const { s } = this
    if (this.free || !this.held) return
    if (this.up) { this.cam.towards(this.cam.min, this.W / 2, this.H / 2, 1); return }
    let u0 = 0, u1 = 0, v0 = 0, v1 = 0
    if (!s.size) { v1 = u1 = Math.max(...BODIES.map((b, i) => (s.known[i] ? b.orbit : 0))); u0 = v0 = -u1 } else {
      const at = s.size === 2 ? NEAR.map((n) => [n.x, n.y]) : WEBS[s.size - 1].at, found = at.filter((_, i) => s.known[i])
      if (found.length) { u0 = Math.min(...found.map((p) => p[0])); u1 = Math.max(...found.map((p) => p[0])); v0 = Math.min(...found.map((p) => p[1])); v1 = Math.max(...found.map((p) => p[1])) }
    }
    // Between fitting its height and fitting its width: the rest is a drag away.
    const zoom = Math.max(0.8, Math.min(2.4, (2 / (v1 - v0 + 0.36)) ** 0.65 * ((2 * this.cam.min) / (u1 - u0 + 0.36)) ** 0.35))
    this.cam.towards(zoom, this.W / 2 + ((u0 + u1) / 2) * this.rx, this.H / 2 + ((v0 + v1) / 2) * this.ry, this.fresh ? 1 : 1 - Math.exp(-dt * 2))
    this.fresh = false
  }
  /** The size on screen of something that is `n` pixels wide on the whole map. */
  private big(n: number) { return Math.round(n * (this.held ? (this.cam.zoom < 1 ? Math.max(0.6, this.cam.zoom) : this.cam.zoom ** 0.4) : this.cam.zoom)) }
  /** On a phone things grow far slower than the map does, so that coming closer pulls them apart. */
  private get held() { return handheld(this.W, this.H) }
  private size(i: number) { return Math.max(3, Math.round(BODIES[i].radius * Math.min(this.rx * 0.75, this.ry) * (this.held ? 1.1 : 1.7) * this.cam.zoom)) }

  private star(x: number, y: number) {
    const { s } = this, { at } = WEBS[s.size - 1]
    return nearest(at.length, 12, (i) => {
      if (s.star[i] > 0 || !s.known[i]) return Infinity
      // Stars are close together on a small screen, so lean towards one that can be reached.
      const gap = Math.hypot(this.X(at[i][0]) - x, this.Y(at[i][1]) - y)
      return gap < 12 && (lost(s, i) || nearestFull(s, i) < 0) ? gap + 5 : gap
    })
  }

  pointer(type: 'move' | 'down' | 'up' | 'leave', x: number, y: number, touch: boolean) {
    this.touch = touch
    if (type === 'leave') { this.mouse = null; return }
    this.mouse = { x: x / PIXEL, y: y / PIXEL }
  }
  private touch = false
  /** The galaxy next door under a point. */
  private disc(x: number, y: number) {
    return NEAR.findIndex((n, i) => this.s.known[i] && Math.hypot(this.X(n.x) - x, this.Y(n.y) - y) < this.radius(i) + 7)
  }
  private radius(i: number) { return Math.max(5, Math.round((0.036 + 0.02 * Math.log10(NEAR[i].area * 10)) * Math.min(this.rx * 0.9, this.ry) * (this.held ? 1.3 : 1.9) * this.cam.zoom)) }
  private onComet(x: number, y: number) {
    const c = cometAt(this.s)
    return c && Math.hypot(this.X(c.x) - x, this.Y(c.y) - y) < this.big(14) ? { x: this.X(c.x), y: this.Y(c.y) } : null
  }
  private body(x: number, y: number) {
    // Generous, as they move, and a miss would cost a probe.
    return nearest(BODIES.length, 11, (i) => { if (!this.s.known[i]) return Infinity; const p = place(i, this.s.time); return Math.hypot(this.X(p.x) - x, this.Y(p.y) - y) - this.size(i) })
  }
  /** With a mouse a click goes there at once, since pointing already explains. By touch a place opens first. The dark gets a probe. */
  tap(x: number, y: number) {
    const { s } = this, a = x / PIXEL, b = y / PIXEL, [u, v] = this.plane(a, b), comet = this.onComet(a, b)
    if (comet) { const got = catchComet(s); this.onLeap(true, got, { x: comet.x * PIXEL, y: (comet.y - this.big(10)) * PIXEL }); return null }
    if (!s.size) {
      const i = this.body(a, b)
      if (i >= 0 && (this.touch || s.body[i] >= 1 || !canLand(s, i))) return `body${i}`
      if (i >= 0) { this.leapt(leapTo(s, i)); return null }
    } else if (s.size === 2) {
      const i = this.disc(a, b)
      if (i >= 0 && (this.touch || s.roles[i])) return `disc${i}`
      if (i >= 0) { this.leapt(jumpTo(s, i)); return null }
    } else {
      const i = this.star(a, b)
      if (i >= 0) { this.leapt(jumpTo(s, i)); return null }
    }
    const cost = probeCost(s)
    if (this.dark(u, v) && launch(s, u, v)) this.onLeap(true, -cost, { x, y })
    return null
  }
  /** Where the sheep of a leap to planet i would come from, and how many. */
  private sent(i: number): Row[] {
    const c = cargo(this.s, i)
    // Always the same two rows: the planet that sends them changes all the time, and the card must not jump with it.
    return [['Leaving from', c ? fill(BODIES[c.pad].name, {}) : '-'], ['Each leap', c ? `+${fmt(Math.max(0, c.n) * FULL)}` : '-']]
  }
  /** A leap with none ready makes the sheep in the corner shake their heads. */
  private leapt(ok: boolean) { if (!ok && this.s.leaps < 1) this.no = 0.4; this.onLeap(ok) }
  private no = 0
  /** The button that the next click would press. */
  aiming = ''
  /** Whether a probe sent this way would find anything new to look at. */
  private dark(u: number, v: number) {
    const { s } = this
    if (!unknown(s) || Math.hypot(u, v) > 1.15) return false
    const p = flight(s, u, v), r = probeSees(s) * 0.6
    return !s.seen.some(([a, b]) => Math.hypot(a - p.tx, b - p.ty) < r)
  }
  choose(id: string | null) { this.chosen = id ? Number(id.slice(4)) : -1 }
  private wave = new Wave()
  /** At home, at the sun or at the black hole, unless that is out of sight. */
  bought(id: string) {
    const { s, W, H } = this
    if (!W || id === 'probe') return null
    const p = id === 'shades' || id === 'plug' ? { x: 0, y: 0 } : s.size ? { x: WEBS[s.size - 1].at[WEBS[s.size - 1].home][0], y: WEBS[s.size - 1].at[WEBS[s.size - 1].home][1] } : place(2, s.time)
    let x = this.X(p.x), y = this.Y(p.y)
    if (x < 9 || y < 9 || x > W - 9 || y > H - 9) { x = W / 2; y = H / 2 }
    this.wave.start(x, y)
    return { x: x * PIXEL, y: y * PIXEL }
  }
  private galaxyRows(i: number): Row[] {
    const { s } = this, n = NEAR[i], all = n.area * WEBS[1].each
    return [n.name, ['Sheep', `${fmt((s.star[i] ?? 0) * all)}/${fmt(all)}`]]
  }
  card(id: string): Card {
    if (id.startsWith('disc') !== (this.s.size === 2)) return { rows: [] }
    if (id.startsWith('disc')) {
      const i = Number(id.slice(4)), { s } = this, rows = this.galaxyRows(i)
      if (!s.roles[i]) {
        const near = nearestFull(s, i) >= 0, ready = s.leaps >= 1
        if (!near) return { rows: [...rows, 'Too far to leap'] }
        return { rows, choices: [{ icon: 'sheep', name: 'Leap there', note: this.wait(ready), on: false, off: !ready, act: () => { jumpTo(s, i) } }] }
      }
      const what = { loom: ['loom', 'Looms', fill('Wool +{n}%', { n: String(LOOM * 100) })], nursery: ['nest', 'Nurseries', fill('Galaxies fill {n}% faster', { n: String(NURSERY * 100) })] }
      return { rows, choices: ROLES.map((r) => ({ icon: what[r][0], name: what[r][1], note: what[r][2], on: s.roles[i] === r, act: () => { s.roles[i] = s.last = r } })) }
    }
    const i = Number(id.slice(4)), { s } = this, b = BODIES[i], c = s.body[i] ?? 0
    const rows: Row[] = [b.name, ['Sheep', `${fmt(c * b.area * FULL)}/${fmt(b.area * FULL)}`]]
    if (GIFTS[i]) rows.push(gave(s, i) ? GIFTS[i] : 'When covered:', ...(gave(s, i) ? [] : [GIFTS[i]]))
    if (!canLand(s, i)) rows.push('Too bright to look at')
    if (c >= 1 || !canLand(s, i)) return { rows }
    rows.push(...this.sent(i))
    const ready = s.leaps >= 1
    return { rows, choices: [{ icon: 'sheep', name: 'Leap there', note: this.wait(ready), on: false, off: !ready, act: () => { this.leapt(leapTo(s, i)) } }] }
  }
  private wait(ready: boolean) { const { s } = this; return ready ? fill('{n} ready', { n: String(Math.floor(s.leaps)) }) : fill('Next leap in', {}) + ` ${dec((1 - (s.leaps % 1)) * leapEvery(s))}s` }
  help() { if (this.s.leaps >= 1) this.key() }
  key() {
    const { s } = this
    if (!s.size) { const i = wanting(s)[0]; if (i !== undefined) this.leapt(leapTo(s, i)) }
    else for (let i = 0; i < s.star.length; i++) if (jumpTo(s, i)) { this.onLeap(true); break }
  }
  spot(id: string): Spot | null {
    if (!this.W) return null
    if (id.startsWith('body')) { if (this.s.size) return null; const p = place(Number(id.slice(4)), this.s.time); return { x: this.X(p.x) * PIXEL, y: this.Y(p.y) * PIXEL, dx: 0, dy: 0, adrift: true } }
    if (id.startsWith('disc')) { if (this.s.size !== 2) return null; const n = NEAR[Number(id.slice(4))]; return { x: this.X(n.x) * PIXEL, y: this.Y(n.y) * PIXEL, dx: 0, dy: 0 } }
    if (id !== 'home0') return null
    const p = this.s.size ? { x: WEBS[this.s.size - 1].at[WEBS[this.s.size - 1].home][0], y: WEBS[this.s.size - 1].at[WEBS[this.s.size - 1].home][1] } : place(2, this.s.time)
    return { x: this.X(p.x) * PIXEL, y: this.Y(p.y) * PIXEL, dx: 0, dy: 0 }
  }

  look() {
    const { mouse: m, s } = this
    if (!m || this.chosen >= 0) return null
    const comet = this.onComet(m.x, m.y)
    if (comet) return { rows: ['Comet', ['Wool', `+${fmt(cometWool(s))}`], 'All your leaps are ready right away'] as Row[], x: comet.x * PIXEL, y: (comet.y - this.big(12)) * PIXEL }
    const wait: Row[] = s.leaps >= 1 ? [] : [['Next leap in', `${dec((1 - (s.leaps % 1)) * leapEvery(s))}s`]]
    if (!s.size) {
      const i = this.body(m.x, m.y)
      if (i < 0) return null
      const b = BODIES[i], p = place(i, s.time)
      const rows: Row[] = [b.name, ['Sheep', `${fmt(s.body[i] * b.area * FULL)}/${fmt(b.area * FULL)}`]]
      if (!canLand(s, i)) rows.push('Too bright to look at')
      else if (GIFTS[i] && !this.touch) rows.push(...(gave(s, i) ? [GIFTS[i]] : ['When covered:', GIFTS[i]]))
      if (s.body[i] < 1 && canLand(s, i)) rows.push(...this.sent(i), ...wait)
      return { rows, x: this.X(p.x) * PIXEL, y: (this.Y(p.y) - this.size(i) - 4) * PIXEL }
    }
    if (s.size === 2) {
      const i = this.disc(m.x, m.y)
      if (i < 0) return null
      const rows = this.galaxyRows(i)
      rows.push(...(s.roles[i] ? ['Click to choose what it does'] : nearestFull(s, i) < 0 ? ['Too far to leap'] : [['Leaving from', fill(NEAR[nearestFull(s, i)].name, {})] as Row, ['Each leap', `+${fmt(Math.min((1 - s.star[i]) * NEAR[i].area, cargoFar(s, nearestFull(s, i), i) * copies(s)) * WEBS[1].each)}`] as Row, ...wait]))
      return { rows, x: this.X(NEAR[i].x) * PIXEL, y: (this.Y(NEAR[i].y) - this.radius(i) - 3) * PIXEL }
    }
    const { at } = WEBS[s.size - 1], i = this.star(m.x, m.y)
    if (i < 0) {
      return s.size === 1 && s.star.some((f, k) => f === 0 && lost(s, k)) && Math.hypot(...this.plane(m.x, m.y)) < 0.09
        ? { rows: ['Black hole', 'Sheep go in. That is all.'], x: m.x * PIXEL, y: (m.y - 6) * PIXEL } : null
    }
    const rows: Row[] = lost(s, i) ? ['Too close to the black hole'] : nearestFull(s, i) < 0 ? ['Too far to leap'] : wait.length ? wait : [s.size === 3 ? 'A click sends some ahead' : 'A click sends sheep here']
    if (giant(s, i) && !lost(s, i)) rows.unshift(s.size === 1 ? 'Red giant' : 'Restless galaxy', 'Bursts when wrapped and scatters sheep all around')
    return { rows, x: this.X(at[i][0]) * PIXEL, y: (this.Y(at[i][1]) - 5) * PIXEL }
  }

  private behind(img: HTMLCanvasElement) {
    const { w, h } = this.back, { cam } = this
    this.ctx.drawImage(img, cam.X((this.W - w) / 2), cam.Y((this.H - h) / 2), w * cam.zoom, h * cam.zoom)
  }
  /** Far background. It dims as the light is used up. */
  private paintSky(left: number) {
    const { rx, ry } = this, { w: W, h: H } = this.back, { size } = this.s
    left = Math.round(left * 12) / 12
    this.sky.update(W, H, [W, H, size, left].join(), { x: 0, y: 0, scale: 1 }, (g) => strips(g, (px, o, y) => {
      const v = (y - H / 2) / ry
      for (let x = 0; x < W; x++, o += 4) {
        const n = hash(x, y), u = (x - W / 2) / rx
        let glow = 0
        if (size === 1) { const r = Math.hypot(u, v); if (r < 1) glow = (1 - r) * (0.55 + 0.45 * Math.cos(2 * (Math.atan2(v, u) - r * 5.2))) * 60 }
        else if (size > 1) glow = Math.max(0, noise(u * 5 + 9, v * 5 + 9) - 0.45) * 70
        glow *= left * (0.8 + n * 0.4)
        const far = n > 0.9965 ? 150 * left : 0
        px[o] = 14 + 6 * left + glow * 0.9 + far; px[o + 1] = 14 + 8 * left + glow * 0.75 + far; px[o + 2] = 28 + 16 * left + glow * 1.25 + far; px[o + 3] = 255
      }
    }))
  }

  private fog = document.createElement('canvas')
  private fogKey = ''
  private lit = 0 // how many of the lit places are already cut out of the dark
  /** What no probe has lit up yet stays black, with a ragged edge. */
  private paintFog() {
    const { s, fog } = this, { w: W, h: H } = this.back
    if (!s.seen.length) return
    const key = [W, H, s.size, probeSees(s), unknown(s) > 0].join()
    const fresh = key !== this.fogKey || this.lit > s.seen.length
    if (fresh || this.lit < s.seen.length) {
      if (fresh) { this.fogKey = key; this.lit = 0; fog.width = W; fog.height = H }
      const g = fog.getContext('2d')!, r = probeSees(s) * (s.size ? 1.15 : 1.2)
      if (unknown(s)) {
        if (fresh) { g.fillStyle = 'rgba(5,5,12,.86)'; g.fillRect(0, 0, W, H) }
        g.fillStyle = '#000'
        g.globalCompositeOperation = 'destination-out'
        const hole = (u: number, v: number, R: number) => {
          const cx = W / 2 + u * this.rx, cy = H / 2 + v * this.ry
          for (let y = Math.floor(-R * this.ry); y <= R * this.ry; y++) {
            const k = 1 - (y / (R * this.ry)) ** 2
            if (k > 0) { const w = Math.round(Math.sqrt(k) * R * this.rx + (hash(y, Math.round(cx)) - 0.5) * 5); g.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2, 1) }
          }
        }
        // A few at a time, or a long list would hold up a frame.
        for (const [u, v] of s.seen.slice(this.lit, this.lit + 6)) hole(u, v, r)
        this.lit = Math.min(s.seen.length, this.lit + 6)
        if (!s.size && fresh) hole(0, 0, 0.56)
        g.globalCompositeOperation = 'source-over'
      } else this.lit = s.seen.length
    }
    if (unknown(s)) this.behind(fog)
  }
  private paintProbes() {
    const { ctx, s } = this
    for (const p of s.probes) {
      const x = this.X(p.x), y = this.Y(p.y), k = (this.clock * 0.7) % 1, R = probeSees(s) * this.cam.zoom * k
      ctx.fillStyle = `rgba(143,208,255,${(0.5 * (1 - k)).toFixed(2)})`
      for (let a = 0; a < 40; a++) ctx.fillRect(Math.round(x + Math.cos(a / 6.37) * R * this.rx), Math.round(y + Math.sin(a / 6.37) * R * this.ry), 1, 1)
      const big = this.big(this.held ? (has(s, 'seekers') ? 8 : 6) : has(s, 'seekers') ? 13 : 9)
      ctx.drawImage(satellite(this.clock % 0.6 < 0.3), Math.round(x) - (big >> 1), Math.round(y) - (big >> 1), big, big)
      // Curious ones go along for the ride.
      if (has(s, 'seekers')) { const img = astronaut(sheep(this.held ? 5 : this.big(8), 3, 0, p.tx < p.x ? 'l' : 'r', false), p.tx < p.x); ctx.drawImage(img, Math.round(x) - (img.width >> 1), Math.round(y - big * 0.3) - img.height) }
    }
    const c = cometAt(s)
    if (c) {
      const x = Math.round(this.X(c.x)), y = Math.round(this.Y(c.y)), wide = this.big(this.held ? 9 : 14), mote = this.big(1), img = sheep(wide, 3, Math.floor(this.clock * 8) % 2, 'l', false)
      for (let k = 0; k < 34; k++) { const n = hash(k, Math.floor(this.clock * 12)); ctx.fillStyle = k < 12 ? '#dff4ff' : k < 22 ? '#8fd0ff' : '#4f7fc0'; if (n > k / 40) ctx.fillRect(x + this.big(6 + k), y + this.big((n - 0.5) * (3 + k * 0.25) - 2), mote * 2, mote) }
      ctx.drawImage(img, x - (wide >> 1), y - Math.round(wide * 0.57))
    }
    const m = this.mouse
    this.aiming = ''
    if (!m || this.touch || this.chosen >= 0 || s.wool < probeCost(s) || c && this.onComet(m.x, m.y)) return
    const [u, v] = this.plane(m.x, m.y), taken = !s.size ? this.body(m.x, m.y) >= 0 : s.size === 2 ? this.disc(m.x, m.y) >= 0 : this.star(m.x, m.y) >= 0
    if (taken || !this.dark(u, v)) return
    this.aiming = 'probe'
    // Where a probe would go from here.
    const p = flight(s, u, v), x = this.X(p.x), y = this.Y(p.y), ex = this.X(p.tx), ey = this.Y(p.ty)
    ctx.fillStyle = 'rgba(143,208,255,.8)'
    dashes(ctx, x, y, ex, ey, 6, (this.clock * 14) % 6)
    for (let a = 0; a < 48; a++) if (a % 4 < 2) ctx.fillRect(Math.round(ex + Math.cos(a / 7.64) * probeSees(s) * this.rx * this.cam.zoom), Math.round(ey + Math.sin(a / 7.64) * probeSees(s) * this.ry * this.cam.zoom), 1, 1)
  }

  frame(dt: number) {
    const [W, H] = fit(this.canvas)
    if (!W || !H) return
    this.W = W; this.H = H; this.clock += dt
    this.cam.min = this.held ? W / (2 * this.rx + 20) : 1
    this.cam.size(W, H, 1, 1 / this.cam.min)
    if (this.level !== this.s.size) { this.cam.reset(); this.free = false; this.fresh = true; this.seen() }
    this.follow(dt)
    const { ctx, s } = this
    const covered = s.size ? s.star.reduce((a, b) => a + b, 0) / s.star.length : s.body[SUN]
    this.paintSky(1 - covered)
    ctx.imageSmoothingEnabled = false
    ctx.fillStyle = '#14162c'; ctx.fillRect(0, 0, W, H)
    this.behind(this.sky.image)
    this.dt = dt
    this.paintFog()
    if (s.size === 2) this.paintNear(); else if (s.size) this.paintWeb(); else this.paintPlanets()
    this.paintProbes()
    this.wave.step(dt, W, H); this.wave.draw(ctx)
    this.no -= dt
    if (this.up) return
    // Leaps ready, bottom left.
    const [w, gap, up] = this.held ? [9, 13, 21] : [14, 18, 26]
    for (let k = 0; k < maxLeaps(s); k++) {
      const ready = Math.max(0, Math.min(1, s.leaps - k)), img = astronaut(has(s, 'shades') ? shaded(sheep(w, 3, 0, 'r', false), false) : sheep(w, 3, 0, 'r', false), false)
      ctx.globalAlpha = ready >= 1 ? 1 : 0.3
      ctx.drawImage(img, 8 + k * gap + (this.no > 0 ? (Math.floor(this.no * 20) % 2 ? 1 : -1) : 0), H - up)
      ctx.globalAlpha = 1
      if (ready < 1) { ctx.fillStyle = '#f7c531'; ctx.fillRect(8 + k * gap, H - up + w - 1, Math.round((w - 1) * ready), 1) }
    }
  }

  private balls: { key: string; img: HTMLCanvasElement }[] = []
  /** A planet, redrawn only when its wool or its shadow has moved. Close by it is the same drawing, only larger. */
  private ball(cx: number, cy: number, r: number, color: string, shade: string, cover: number, seed: number, light: number) {
    const R = Math.max(1, Math.min(r, 34)), turn = Math.round(light * 8) / 8, thick = has(this.s, 'thick'), straw = has(this.s, 'nest'), key = [R, Math.round(cover * 80), turn, thick, straw].join()
    const kept = this.balls[seed] ??= { key: '', img: document.createElement('canvas') }, side = R * 2 + 5
    if (kept.key !== key) {
      kept.key = key
      kept.img.width = kept.img.height = side
      const g = kept.img.getContext('2d')!, img = g.createImageData(side, side), rgb = (c: string) => [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16))
      const day = rgb(color), night = rgb(shade), ca = Math.cos(turn), sa = Math.sin(turn)
      for (let y = -R - 1; y <= R + 1; y++) for (let x = -R - 1; x <= R + 1; x++) {
        const n = hash(x + seed * 50, y), d = x * x + y * y, limit = R * R + R * 0.6
        // A thicker fleece sticks out past the edge.
        if (d > limit && !(thick && cover > 0.2 && d < limit + R * 1.7 && n < cover * 0.8)) continue
        const dark = seed !== SUN && x * ca + y * sa < -R * 0.25, wool = cover > 0 && n * 0.96 + 0.02 < cover
        const c = wool ? (n > 0.9 * cover && R > 5 && (x + y) % 3 === 0 ? [51, 45, 59] : straw && hash(y, x + seed) > 0.86 ? (dark ? [160, 126, 62] : [240, 200, 96]) : dark ? [169, 166, 189] : [244, 242, 234]) : dark || (seed === 4 && (y + 40) % 6 < 2) ? night : day
        const o = ((y + R + 2) * side + x + R + 2) * 4
        img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255
      }
      g.putImageData(img, 0, 0)
    }
    const k = r / R
    this.ctx.drawImage(kept.img, Math.round(cx - (R + 2) * k), Math.round(cy - (R + 2) * k), Math.round(side * k), Math.round(side * k))
  }

  /** A planet asleep goes dark, and one of them can be seen lying on it. */
  private nap(i: number, x: number, y: number, r: number) {
    if (!this.up || this.up[i] === 1) return false
    const { ctx } = this
    disc(ctx, x, y, r + 1, 'rgba(24,26,72,.62)')
    const img = lying(sheep(Math.max(7, Math.round(r * 1.1)), 3, 0, i % 2 ? 'l' : 'r', false))
    ctx.drawImage(img, Math.round(x - img.width / 2), Math.round(y - img.height / 2))
    return true
  }
  private holes: HTMLCanvasElement[] = []
  /** The black hole flickers between four drawings, and the sock is a fifth. */
  private hole(shut: boolean) {
    const i = shut ? 4 : Math.floor(this.clock * 6) % 4, R = 20
    if (!this.holes[i]) {
      const c = this.holes[i] = document.createElement('canvas'), g = c.getContext('2d')!
      c.width = R * 4 + 13; c.height = R * 2 + 7
      for (let y = -R - 3; y <= R + 3; y++) for (let x = -(R + 3) * 2; x <= (R + 3) * 2; x++) {
        const d = Math.hypot(x / 1.5, y) / R
        if (d > 1.25) continue
        g.fillStyle = shut ? ((Math.floor(x / 2) + Math.floor(y / 2)) % 2 ? '#e9e5da' : Math.abs(y) % 7 < 2 ? '#d9483b' : '#f7f4ea') : d < 1 ? '#05050a' : hash(x, y + i * 40) > 0.4 ? '#f0a35a' : '#a8553a'
        g.fillRect(x + (R + 3) * 2, y + R + 3, 1, 1)
      }
    }
    return this.holes[i]
  }

  private paintPlanets() {
    const { ctx, s } = this
    ctx.fillStyle = 'rgba(160,175,220,.22)'
    BODIES.forEach((b, i) => {
      if (i === SUN || !s.known[i]) return
      for (let a = 0; a < 150; a++) ctx.fillRect(Math.round(this.X(Math.cos((a / 75) * Math.PI) * b.orbit)), Math.round(this.Y(Math.sin((a / 75) * Math.PI) * b.orbit)), 1, 1)
    })
    const sun = this.size(SUN), CX = this.X(0), CY = this.Y(0)
    if (s.body[SUN] < 1) {
      ctx.fillStyle = `rgba(255,190,80,${0.1 * (1 - s.body[SUN])})`
      for (const r of [sun + 4, sun + 8, sun + 13]) { ctx.beginPath(); ctx.arc(CX, CY, r + Math.sin(this.clock * 2) * 0.7, 0, 7); ctx.fill() }
    }
    this.ball(CX, CY, sun, BODIES[SUN].color, BODIES[SUN].shade, s.body[SUN], SUN, 0)
    this.nap(SUN, CX, CY, sun)
    for (let i = 0; i < SUN; i++) {
      if (!s.known[i]) continue
      const p = place(i, s.time), x = this.X(p.x), y = this.Y(p.y), r = this.size(i), b = BODIES[i]
      if (b.name === 'Saturn') { ctx.fillStyle = '#b8a472'; ctx.fillRect(Math.round(x - r * 1.9), Math.round(y) - 1, Math.round(r * 3.8), 1); ctx.fillStyle = '#e8d8a6'; ctx.fillRect(Math.round(x - r * 1.7), Math.round(y), Math.round(r * 3.4), 1) }
      this.ball(x, y, r, b.color, b.shade, s.body[i], i, Math.atan2(-p.y * this.ry, -p.x * this.rx))
      if (b.name === 'Saturn') { ctx.fillStyle = '#e8d8a6'; ctx.fillRect(Math.round(x - r), Math.round(y) + 1, r * 2, 1) }
      if (this.nap(i, x, y, r)) continue
      // Whoever has wool enough wears the glasses too.
      if (has(s, 'shades') && s.body[i] > 0.6 && r >= 4) { const u = Math.max(1, Math.round(r / 5)), l = Math.round(x), t = Math.round(y - r * 0.25); ctx.fillStyle = '#f7c531'; ctx.fillRect(l - u * 4, t, u * 8, u); ctx.fillStyle = '#111018'; ctx.fillRect(l - u * 3, t + u, u * 2, u * 2); ctx.fillRect(l + u, t + u, u * 2, u * 2) }
    }
    // The charts: where the next sheep to leave on its own is going.
    const next = has(s, 'nav') && !this.up ? wanting(s)[0] : undefined, plan = next === undefined ? null : course(s, next)
    if (plan) {
      const x = this.X(plan.from.x), y = this.Y(plan.from.y), dx = this.X(plan.to.x) - x, dy = this.Y(plan.to.y) - y, d = Math.hypot(dx, dy) || 1
      ctx.fillStyle = 'rgba(247,197,49,.6)'
      for (let k = (this.clock * 8) % 8; k < d; k += 8) ctx.fillRect(Math.round(x + (dx * k) / d), Math.round(y + (dy * k) / d), 2, 1)
    }
    if (has(s, 'sling')) { const p = place(2, s.time), w = this.big(13); ctx.drawImage(drawing('sling'), Math.round(this.X(p.x) - w / 2), Math.round(this.Y(p.y) - this.size(2) - w), w, w) }
    const m = this.mouse, aim = m && !this.touch && this.chosen < 0 ? this.body(m.x, m.y) : -1
    if (m && s.leaps >= 1 && aim >= 0 && s.body[aim] < 1 && canLand(s, aim)) {
      const way = course(s, aim), from = way?.from ?? place(aim, s.time), to = way?.to ?? from
      const x = this.X(from.x), y = this.Y(from.y), ex = this.X(to.x), ey = this.Y(to.y)
      ctx.fillStyle = '#fff'
      dashes(ctx, x, y, ex, ey, 6, (this.clock * 14) % 6)
    }
    for (const v of s.shots) {
      const wide = this.held ? this.big(huge(s) ? 11 : 8) : this.big(huge(s) ? 20 : 10), left = v.bx < v.ax, img = this.traveller(wide, Math.floor(this.clock * 8) % 2, left)
      // They spread out side by side, the outer ones a little behind, and come together to land.
      const k = Math.max(0, Math.min(1, 1 - (v.left + Math.abs(v.lane) * 0.09 * v.all * (v.left / v.all)) / v.all)), sx = this.X(v.ax), sy = this.Y(v.ay), dx = this.X(v.bx) - sx, dy = this.Y(v.by) - sy, d = Math.hypot(dx, dy) || 1
      const out = v.lane * wide * 1.15 * Math.min(1, Math.sin(k * Math.PI) * 1.6), x = Math.round(sx + dx * k - (dy / d) * out - wide / 2), y = Math.round(sy + dy * k + (dx / d) * out - wide * 0.4)
      // Springs under their feet, still bouncing.
      if (has(s, 'three')) for (let k = 0; k < 3; k++) { ctx.fillStyle = k % 2 ? '#6d7488' : '#c9c6d3'; ctx.fillRect(x + Math.round(wide * 0.22) + (k % 2), y + img.height + k * (1 + (Math.floor(this.clock * 10) % 2)), Math.round(wide * 0.4), 1) }
      ctx.drawImage(img, x - ((img.width - wide) >> 1), y)
    }
  }

  /** A sheep on a leap, with all it has been given. */
  private traveller(w: number, pose: number, left: boolean) {
    const { s } = this
    let img = sheep(w, 3, pose, left ? 'l' : 'r', false)
    if (has(s, 'shades')) img = shaded(img, left)
    img = astronaut(img, left)
    return has(s, 'long') ? tall(img) : img
  }
  /** For each place of a web, the closest one before it in the list. */
  private links = WEBS.map(({ at }) => at.map(([u, v], i) => { let best = -1, near = Infinity; for (let j = 0; j < i; j++) { const d = Math.hypot(at[j][0] - u, at[j][1] - v); if (d < near) { near = d; best = j } } return best }))

  private dt = 0
  private paintWeb() {
    const { ctx, s } = this, { at } = WEBS[s.size - 1]
    if (s.size === 1) {
      const img = this.hole(s.upgrades.includes('plug')), k = (this.ry * HOLE * 0.3 * this.cam.zoom) / 20
      ctx.drawImage(img, Math.round(this.X(0) - (img.width / 2) * k), Math.round(this.Y(0) - (img.height / 2) * k), Math.round(img.width * k), Math.round(img.height * k))
    }
    if (has(s, 'quick') || s.size === 3) this.paintTrails()
    if (has(s, 'yarn') && s.size === 3) {
      // Yarn from one wrapped galaxy to the next.
      ctx.strokeStyle = '#a78be0'; ctx.globalAlpha = 0.6; ctx.lineWidth = 1; ctx.beginPath()
      at.forEach(([u, v], i) => { const j = this.links[s.size - 1][i]; if (j >= 0 && s.star[i] >= 1 && s.star[j] >= 1) { ctx.moveTo(Math.round(this.X(u)) + 0.5, Math.round(this.Y(v)) + 0.5); ctx.lineTo(Math.round(this.X(at[j][0])) + 0.5, Math.round(this.Y(at[j][1])) + 0.5) } })
      ctx.stroke(); ctx.globalAlpha = 1
    }
    const dark = has(s, 'loom3')
    at.forEach(([u, v], i) => {
      const x = Math.round(this.X(u)), y = Math.round(this.Y(v)), f = s.star[i]
      if (!s.known[i] && !f) return
      if (x < -30 || y < -30 || x > this.W + 30 || y > this.H + 30) return
      const px = (a: number, b: number, w: number, h: number) => { const l = this.big(a), t = this.big(b); ctx.fillRect(x + l, y + t, this.big(a + w) - l, this.big(b + h) - t) }
      const red = giant(s, i), out = !!this.up && this.up[i] < 1
      if (f >= 1 && !this.done.has(i)) { this.done.add(i); if (red) this.waves.push({ i, age: 0 }) }
      if (f < 1) this.done.delete(i)
      if (f >= 1 && (this.held ? this.big(5) >= 7 : this.cam.zoom > 2)) { let img = sheep(this.big(5), 3, 0, i % 2 ? 'l' : 'r', false); if (dark) img = dyed(img, [120, 108, 176]); img = out ? lying(img) : astronaut(img, !!(i % 2)); ctx.drawImage(img, x - (img.width >> 1), y - (img.height >> 1)); return }
      if (f >= 1 && this.held && this.cam.zoom < 0.95) {
        // From this far on a phone there is only room for a speck of wool.
        ctx.fillStyle = out ? '#5a5a88' : dark ? '#7d72b0' : '#dedbe6'; ctx.fillRect(x - 1, y - 1, 3, 2); ctx.fillStyle = out ? '#3a3a62' : dark ? '#3d3860' : '#8b88a4'; ctx.fillRect(x - 1, y + 1, 2, 1); ctx.fillStyle = '#332d3b'; ctx.fillRect(x + 1, y, 1, 1)
        return
      }
      if (f >= 1) {
        ctx.fillStyle = out ? '#3a3a62' : dark ? '#3d3860' : '#8b88a4'; px(-2, -1, 5, 3); px(-1, -2, 3, 5)
        ctx.fillStyle = out ? '#5a5a88' : dark ? '#7d72b0' : '#dedbe6'; px(-1, -1, 3, 2); px(-2, -1, 1, 1)
        ctx.fillStyle = '#332d3b'; px(1, -1, 2, 2)
        return
      }
      const c = STARS[Math.floor(hash(i, 8) * STARS.length)], twinkle = Math.sin(this.clock * 2 + i) > 0.6
      ctx.globalAlpha = lost(s, i) ? 0.45 : 1
      if (red) {
        const R = 3 + (Math.sin(this.clock * 3 + i) > 0 ? 1 : 0)
        ctx.fillStyle = 'rgba(232,80,60,.3)'; px(-R - 1, -R + 1, R * 2 + 3, R * 2 - 1); px(-R + 1, -R - 1, R * 2 - 1, R * 2 + 3)
        ctx.fillStyle = '#e8604f'; px(-3, -2, 7, 5); px(-2, -3, 5, 7); ctx.fillStyle = '#ffb27a'; px(-1, -2, 2, 2)
      }
      ctx.fillStyle = c
      if (red) { /* drawn above */ } else if (s.size === 1) {
        px(0, 0, 2, 2)
        if (twinkle) { px(-1, 0, 4, 1); px(0, -1, 1, 4) }
      } else {
        // A small slanted spiral.
        const d = hash(i, 9) > 0.5 ? 1 : -1
        for (const [a, b] of [[0, 0], [1, 0], [2, -d], [3, -d], [-1, 0], [-2, d], [-3, d], [0, 1], [1, -1]]) px(a, b, 1, 1)
      }
      ctx.globalAlpha = 1
      if (f > 0) { ctx.fillStyle = '#f7f4ea'; for (let k = 0; k < f * 9; k++) px(-1 + (k % 3), -1 + Math.floor(k / 3), 1, 1) }
    })
    for (const q of this.waves) {
      q.age += this.dt
      const [u, v] = at[q.i], k = Math.min(1, q.age / 0.9), R = BLAST * k * this.cam.zoom
      ctx.globalAlpha = 1 - k; ctx.fillStyle = '#ffd08a'
      for (let a = 0; a < 90; a++) ctx.fillRect(Math.round(this.X(u) + Math.cos(a / 14.3) * R * this.rx), Math.round(this.Y(v) + Math.sin(a / 14.3) * R * this.ry), 2, 2)
      ctx.globalAlpha = 1
    }
    this.waves = this.waves.filter((q) => q.age < 0.9)
    // The last few are pointed out.
    if (bare(s) <= 8) at.forEach(([u, v], i) => { if (s.star[i] === 0 && s.known[i] && !lost(s, i)) this.corners(Math.round(this.X(u)), Math.round(this.Y(v)), 6 + Math.floor((this.clock * 3) % 3), '#f7c531') })
    this.paintJumps()
    const m = this.mouse, i = m && !this.touch ? this.star(m.x, m.y) : -1
    if (i >= 0 && !lost(s, i)) {
      const j = nearestFull(s, i), x = Math.round(this.X(at[i][0])), y = Math.round(this.Y(at[i][1]))
      if (j < 0) return
      this.corners(x, y, 5, '#fff')
      const fx = this.X(at[j][0]), fy = this.Y(at[j][1])
      dashes(ctx, fx, fy, x, y, 5, (this.clock * 14) % 5, 5)
    }
  }
  private corners(x: number, y: number, r: number, color: string) {
    const { ctx } = this
    ctx.fillStyle = color
    for (const [a, b] of [[-r, -r], [r, -r], [-r, r], [r, r]]) { const n = this.big(1), X = x + this.big(a), Y = y + this.big(b); ctx.fillRect(X - (a > 0 ? n : 0), Y, n * 2, n); ctx.fillRect(X, Y - (b > 0 ? n : 0), n, n * 2) }
  }
  private trails: { from: number; to: number; age: number }[] = []
  private known = new WeakSet<object>()
  /** Where they have just flown stays lit for a while, so the web can be seen weaving itself. */
  private paintTrails() {
    const { ctx, s } = this, { at } = WEBS[s.size - 1]
    for (const j of s.jumps) if (!this.known.has(j)) { this.known.add(j); if (this.trails.length < 90) this.trails.push({ from: j.from, to: j.to, age: 0 }) }
    ctx.fillStyle = '#8fd0ff'
    for (const q of this.trails) {
      q.age += this.dt
      if (!at[q.from] || !at[q.to]) { q.age = 9; continue }
      const x = this.X(at[q.from][0]), y = this.Y(at[q.from][1]), dx = this.X(at[q.to][0]) - x, dy = this.Y(at[q.to][1]) - y, d = Math.hypot(dx, dy) || 1, far = Math.min(1, q.age / 1.2)
      ctx.globalAlpha = 0.7 * Math.max(0, 1 - q.age / 5)
      for (let k = 0; k < d * far; k += 3) ctx.fillRect(Math.round(x + (dx * k) / d), Math.round(y + (dy * k) / d), 1, 1)
    }
    ctx.globalAlpha = 1
    this.trails = this.trails.filter((q) => q.age < 5)
  }
  private paintJumps() {
    const { ctx, s } = this, { at } = WEBS[s.size - 1]
    for (const j of s.jumps) {
      const k = 1 - j.left / 1.2, [ax, ay] = at[j.from], [bx, by] = at[j.to]
      // Bent light takes them round whatever is in the way.
      const x = this.X(ax + (bx - ax) * k), y = this.Y(ay + (by - ay) * k) - Math.sin(k * Math.PI) * this.big(s.size === 2 && has(s, 'lens') ? 26 : 5)
      const wide = this.big(6), img = this.traveller(wide, 0, bx < ax), flap = Math.floor(this.clock * 10) % 2
      for (let n = has(s, 'scouts') ? 2 : s.size === 1 && has(s, 'crowd') ? 3 : 0; n >= 0; n--) {
        const X = Math.round(x) - (wide >> 1) - Math.sign(bx - ax) * this.big(n * 5), Y = Math.round(y) - (wide >> 1) + this.big(n % 2 ? 3 : 0)
        if (has(s, 'wings')) { ctx.fillStyle = '#c9d6f2'; ctx.fillRect(X + this.big(1), Y - this.big(flap ? 2 : 0), this.big(2), this.big(3)); ctx.fillRect(X + this.big(3), Y - this.big(flap ? 1 : -1), this.big(1), this.big(2)) }
        ctx.drawImage(img, X - ((img.width - wide) >> 1), Y)
      }
    }
  }

  private paintNear() {
    const { ctx, s, clock } = this
    const m = this.mouse, over = m && !this.touch ? this.disc(m.x, m.y) : -1
    // Threads between the galaxies that work together.
    const yarn = has(s, 'yarn')
    ctx.fillStyle = yarn ? '#a78be0' : 'rgba(247,244,234,.28)'
    NEAR.forEach((n, i) => {
      if (!s.roles[i] || !i) return
      const j = NEAR.reduce((b, o, k) => (k !== i && s.roles[k] && o.area < n.area && (b < 0 || Math.hypot(o.x - n.x, o.y - n.y) < Math.hypot(NEAR[b].x - n.x, NEAR[b].y - n.y)) ? k : b), -1)
      if (j < 0) return
      const x = this.X(n.x), y = this.Y(n.y), ex = this.X(NEAR[j].x), ey = this.Y(NEAR[j].y)
      dashes(ctx, x, y, ex, ey, yarn ? 1 : 3)
    })
    // With yarn they need not leap: they walk along it to the ones still filling up.
    if (yarn) NEAR.forEach((n, i) => {
      if (s.roles[i] || !s.known[i]) return
      const j = NEAR.reduce((b, o, k) => (s.roles[k] && (b < 0 || Math.hypot(o.x - n.x, o.y - n.y) < Math.hypot(NEAR[b].x - n.x, NEAR[b].y - n.y)) ? k : b), -1)
      if (j < 0) return
      const x = this.X(NEAR[j].x), y = this.Y(NEAR[j].y), dx = this.X(n.x) - x, dy = this.Y(n.y) - y, d = Math.hypot(dx, dy) || 1, img = sheep(this.big(6), 3, Math.floor(clock * 6) % 2, dx < 0 ? 'l' : 'r', false)
      ctx.fillStyle = '#a78be0'
      for (let k = 0; k < d; k++) ctx.fillRect(Math.round(x + (dx * k) / d), Math.round(y + (dy * k) / d), 1, 1)
      const gap = this.big(16)
      for (let k = (clock * 7 + i * 5) % gap; k < d; k += gap) ctx.drawImage(img, Math.round(x + (dx * k) / d - img.width / 2), Math.round(y + (dy * k) / d - img.height))
    })
    NEAR.forEach((n, i) => {
      if (!s.known[i]) return
      const x = Math.round(this.X(n.x)), y = Math.round(this.Y(n.y)), R = this.radius(i)
      if (x < -R || y < -R || x > this.W + R || y > this.H + R) return
      { const small = Math.min(R, 30), k = R / small, side = Math.round((small * 2 + 3) * k); ctx.drawImage(this.galaxy(i, small), x - (side >> 1), y - (side >> 1), side, side) }
      const role = s.roles[i]
      if (has(s, 'wings') && !role && s.star[i] > 0) for (const f of [-1, 1]) for (let k = 0; k < 4; k++) {
        const up = Math.sin(clock * 5 + i) * k * 1.2, w = this.big(3), h = this.big(5 - k)
        ctx.fillStyle = k % 2 ? '#c9d6f2' : '#f7f4ea'; ctx.fillRect(Math.round(x + f * (R * 0.8 + this.big(k * 3)) - (f < 0 ? w : 0)), Math.round(y - h / 2 - this.big(up)), w, h)
      }
      if (role) {
        // A flag in the color of its work.
        ctx.fillStyle = '#f7f4ea'; ctx.fillRect(x, y - this.big(9), this.big(1), this.big(9))
        ctx.fillStyle = { loom: '#f7c531', nursery: '#8ac45f' }[role]; ctx.fillRect(x + this.big(1), y - this.big(9), this.big(6), this.big(4))
      } else if (s.star[i] > 0) {
        ctx.fillStyle = '#2a2536'; ctx.fillRect(x - this.big(8) - 1, y + R + 2, this.big(16) + 2, this.big(1) + 2)
        ctx.fillStyle = '#f7f4ea'; ctx.fillRect(x - this.big(8), y + R + 3, this.big(16 * s.star[i]), this.big(1))
      }
      if (i !== over) return
      ctx.fillStyle = '#fff'
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const n = this.big(1), X = x + a * (R + 2 * n), Y = y + b * (R + 2 * n); ctx.fillRect(X - (a > 0 ? 2 * n : 0), Y, 3 * n, n); ctx.fillRect(X, Y - (b > 0 ? 2 * n : 0), n, 3 * n) }
      const from = s.star[i] < 1 && !role ? nearestFull(s, i) : -1
      if (from < 0) return
      const fx = this.X(NEAR[from].x), fy = this.Y(NEAR[from].y)
      dashes(ctx, fx, fy, x, y, 6, (clock * 14) % 6, R)
    })
    this.paintJumps()
  }
  private discs: { key: string; img: HTMLCanvasElement }[] = []
  /** A small galaxy that turns slowly and goes white as it fills with sheep. Redrawn a few times a second at most. */
  private galaxy(i: number, R: number) {
    // One is redrawn in each frame. The others can wait their turn.
    const kept = this.discs[i] ??= { key: '', img: document.createElement('canvas') }
    if (kept.key && Math.floor(this.clock * 60) % NEAR.length !== i) return kept.img
    const n = NEAR[i], cover = this.s.star[i], turn = Math.floor(this.clock * 2 + i) * 0.05, key = [R, Math.round(cover * 60), turn].join()
    if (kept.key === key) return kept.img
    kept.key = key
    const size = R * 2 + 3, img = kept.img
    img.width = img.height = size
    const g = img.getContext('2d')!, data = g.createImageData(size, size), rgb = (c: string) => [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16))
    const arm = rgb(n.color), core = rgb(n.core), lean = i * 1.3, flat = { spiral: 0.72, ring: 0.62, oval: 0.55, tail: 0.6, cloud: 0.85 }[n.shape]
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const a = (x - R - 1) / R, b = (y - R - 1) / R, u = a * Math.cos(lean) + b * Math.sin(lean), v = (b * Math.cos(lean) - a * Math.sin(lean)) / flat
      const d = Math.hypot(u, v), noise_ = hash(x + i * 97, y)
      if (d > 1) continue
      const angle = Math.atan2(v, u) - turn
      const lit = d < 0.2 ? 1
        : n.shape === 'spiral' ? (Math.cos(2 * angle - d * 8) > -0.15 ? 1 - d * 0.6 : 0.18)
        : n.shape === 'ring' ? (d > 0.62 && d < 0.94 ? 0.95 : 0.2 + 0.25 * Math.max(0, Math.cos(5 * angle)))
        : n.shape === 'tail' ? (u > 0.1 ? (Math.abs(v - 0.2 * Math.sin(u * 5)) < 0.22 ? 0.75 : 0) : 1 - d * 0.6)
        : n.shape === 'cloud' ? Math.max(0, noise(x / R * 3 + i * 9, y / R * 3) * 1.5 - d * 0.55)
        : 1.05 - d
      if (lit * (0.75 + noise_ * 0.5) < 0.3) continue
      const wool = noise_ * 0.97 + 0.015 < cover, k = Math.max(0, 1 - d * 2.6), o = (y * size + x) * 4
      const c = wool ? (hash(y, x + i) > 0.93 && R > 7 ? [51, 45, 59] : [244 - 60 * d, 242 - 62 * d, 238 - 45 * d]) : arm.map((q, z) => (q * (1 - k) + core[z] * k) * (0.45 + 0.55 * Math.min(1, lit)))
      data.data.set([c[0], c[1], c[2], 255], o)
    }
    g.putImageData(data, 0, 0)
    return img
  }
}
