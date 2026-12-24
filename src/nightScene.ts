import { hash, noise } from './act.ts'
import { WINDOWS, building, sheep, tree, type Building, type Plant } from './sprites.ts'

type Lamp = { x: number; y: number; w: number; off: number }
const FAR = 90 // rows of hill kept below the horizon, for when the view bobs

/** A drawing as it looks at night. */
const dimmed = new Map<HTMLCanvasElement, HTMLCanvasElement>()
function dim(img: HTMLCanvasElement) {
  let c = dimmed.get(img)
  if (c) return c
  c = document.createElement('canvas')
  c.width = img.width; c.height = img.height
  const g = c.getContext('2d')!
  g.drawImage(img, 0, 0)
  g.globalCompositeOperation = 'multiply'; g.fillStyle = '#58639c'; g.fillRect(0, 0, c.width, c.height)
  g.globalCompositeOperation = 'destination-in'; g.drawImage(img, 0, 0)
  dimmed.set(img, c)
  return c
}

/**
 * What lies behind the sheep being counted: whatever that day filled with them.
 * The farm, then villages, then a world under wool, then a sky with nothing left in it.
 */
export class NightScene {
  private day: number
  private W = 0
  private H = 0
  private floor = 0
  private sky = document.createElement('canvas')
  private hills = document.createElement('canvas')
  private ground = document.createElement('canvas')
  private stars: [number, number, number][] = []
  private lamps: Lamp[] = []
  private smoke: [number, number][] = []
  private eyes: [number, number, number][] = []
  private clock = 0
  constructor(day: number) { this.day = day }

  private far(x: number) { return Math.round(this.floor - 26 - noise(x / 64 + this.day * 31, 3) * 34 - noise(x / 19, 8) * 5) }
  private mid(x: number) { return Math.round(this.floor - 7 - noise(x / 48 + this.day * 17, 5) * 25) }

  private build(W: number, H: number, floor: number) {
    this.W = W; this.H = H; this.floor = floor
    this.stars = []; this.lamps = []; this.smoke = []; this.eyes = []
    const { day, sky, hills, ground } = this
    for (const c of [sky, ground]) { c.width = W; c.height = H }
    hills.width = W; hills.height = floor + FAR
    this.paintSky(sky.getContext('2d')!)
    this.paintHills(hills.getContext('2d')!)
    this.paintGround(ground.getContext('2d')!)
    if (day < 4) for (let i = 0; i < (W * floor) / 900; i++) this.stars.push([Math.floor(hash(i, 5) * W), Math.floor(hash(i, 6) ** 1.4 * (floor - 34)), hash(i, 7) * 9])
    // None in front of the moon.
    this.stars = this.stars.filter(([x, y]) => Math.hypot(x - W * 0.82, y - floor * 0.26) > 20)
  }

  private paintSky(g: CanvasRenderingContext2D) {
    const { W, H, floor, day } = this, bands = day === 4 ? ['#0b0c1c', '#0d0f22', '#101328'] : ['#121733', '#161c3a', '#1b2246', '#222a54', '#2a3363']
    const img = g.createImageData(W, H), px = img.data, rgb = bands.map((c) => [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)))
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      // Bands of color that break up into each other.
      const at = Math.min(bands.length - 1, Math.max(0, (y / floor) * bands.length - 0.5)), c = rgb[Math.min(bands.length - 1, Math.floor(at) + (at % 1 > 0.3 + ((x + y) % 2) * 0.35 ? 1 : 0))], o = (y * W + x) * 4
      px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = 255
    }
    g.putImageData(img, 0, 0)
    if (day === 4) return
    const mx = Math.round(W * 0.82), my = Math.round(floor * 0.26), R = W < 160 ? 9 : 13
    const disc = (cx: number, cy: number, r: number, c: string) => { g.fillStyle = c; for (let y = -r; y <= r; y++) { const half = Math.round(Math.sqrt(r * r - y * y + r * 0.5)); g.fillRect(cx - half, cy + y, half * 2 + 1, 1) } }
    disc(mx, my, R + 7, 'rgba(140,150,220,.07)'); disc(mx, my, R + 3, 'rgba(140,150,220,.1)')
    if (day === 3) {
      // By now it has a coat as well.
      for (let k = 0; k < 14; k++) disc(Math.round(mx + Math.cos(k * 0.449) * R), Math.round(my + Math.sin(k * 0.449) * R), 3, '#d9d8e6')
      disc(mx, my, R, '#f1efe6'); disc(mx - 2, my + 1, Math.round(R * 0.5), '#3a3346')
      g.fillStyle = '#f7f4ea'; g.fillRect(mx - 5, my - 1, 2, 2); g.fillRect(mx, my - 1, 2, 2)
      return
    }
    disc(mx, my, R, '#ece8d6')
    if (day === 1) { g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip(); disc(mx - Math.round(R * 0.55), my - Math.round(R * 0.25), Math.round(R * 0.92), '#1a2144'); g.restore() }
    else for (const [x, y, r] of [[-4, -3, 3], [4, 3, 2], [3, -6, 1], [-3, 6, 1]]) disc(mx + x, my + y, r, '#cfcbbd')
  }

  private paintHills(g: CanvasRenderingContext2D) {
    const { W, day } = this, H = g.canvas.height, wool = day === 3
    const slope = (top: (x: number) => number, color: string, edge: string, dark: string, lump: number) => {
      for (let x = 0; x < W; x++) {
        const y = top(x)
        g.fillStyle = color; g.fillRect(x, y, 1, H - y)
        g.fillStyle = edge; g.fillRect(x, y, 1, 1)
        for (let k = y + 2; k < H; k++) if (hash(x >> 1, k * 3 + lump) > 0.955) { g.fillStyle = dark; g.fillRect(x, k, 1, 1) }
      }
    }
    if (wool) {
      this.flock(g, (x) => this.far(x), 6, '#4c5284', '#41477a', '#1c2146')
      // The one thing still showing.
      const cx = Math.round(W * 0.2), church = dim(building('church', 26))
      g.drawImage(church, cx - 13, this.mid(cx) - 20)
      this.lamps.push({ x: cx - 1, y: this.mid(cx) - 11, w: 2, off: 0.8 })
      this.flock(g, (x) => this.mid(x), 11, '#7277a6', '#5c6192', '#232849')
      return
    }
    const last = day === 4
    slope((x) => this.far(x), last ? '#131630' : '#1f2750', last ? '#191d3c' : '#2a3465', last ? '#101229' : '#1b2247', 1)
    const plant = (x: number, y: number, w: number, kind: Plant) => { const img = dim(tree(w, kind)); g.drawImage(img, x - (w >> 1), y - img.height + 2) }
    const house = (x: number, y: number, w: number, kind: Building, off: number) => {
      g.drawImage(dim(building(kind, w)), x - (w >> 1), y - w + 2)
      for (const [fx, fy] of WINDOWS) this.lamps.push({ x: x - (w >> 1) + Math.round(w * fx), y: y - w + 2 + Math.round(w * fy), w: Math.max(1, Math.round(w * 0.12)), off })
    }
    if (!last) for (let i = 0; i < W / 6; i++) { const x = Math.floor(hash(i, 21) * W); if (noise(x / 26, 40) > 0.45) plant(x, this.far(x) + 1, 5 + Math.floor(hash(i, 22) * 4), hash(i, 23) > 0.5 ? 'pine' : 'oak') }
    if (day === 2) for (let i = 0; i < W / 17; i++) { const x = Math.floor(hash(i, 31) * W); house(x, this.far(x) + 4 + Math.floor(hash(i, 32) * 9), 8, 'house', 0.15 + hash(i, 33) * 0.7) }
    slope((x) => this.mid(x), last ? '#171a36' : '#242e5a', last ? '#1e2244' : '#323d72', last ? '#121530' : '#1f284f', 2)
    // Ploughed land and hedges on the near hills.
    if (!last) for (let x = 0; x < W; x++) {
      const y = this.mid(x), plot = Math.floor(x / 37 + 0.3)
      for (let k = y + 3; k < H; k += 3) if (hash(plot, 51) > 0.55) { g.fillStyle = '#1f284f'; g.fillRect(x, k, 1, 1) }
      if ((x + 26) % 37 === 0) { g.fillStyle = '#1a2246'; for (let k = 0; k < 40; k += 2) g.fillRect(x + (k >> 3), y + k, 2, 2) }
    }
    const taken: [number, number][] = [], free = (x: number, r: number) => taken.every(([a, b]) => Math.abs(a - x) > r + b) && (taken.push([x, r]), true)
    if (last) {
      // You left a light on. Everything else out there is looking at it.
      const x = Math.round(W * 0.2); free(x, 24); house(x, this.mid(x) + 4, 26, 'home', 9); this.smoke.push([x + 7, this.mid(x) - 20])
      for (let i = 0; i < W / 9; i++) { const ex = Math.floor(hash(i, 71) * W), far = i % 2 === 0; if (free(ex, 5)) this.eyes.push([ex, (far ? this.far(ex) : this.mid(ex)) + 4 + Math.floor(hash(i, 72) * 8), hash(i, 73) * 7]) }
      return
    }
    if (day === 1) {
      const x = Math.round(W * 0.2), b = Math.round(W * 0.68)
      free(x, 20); house(x, this.mid(x) + 5, 32, 'home', 0.75); this.smoke.push([x + 8, this.mid(x) - 24])
      if (W > 200) { free(b, 20); house(b, this.mid(b) + 5, 30, 'farm', 0.35) }
    } else {
      const c = Math.round(W * 0.24)
      free(c, 15); house(c, this.mid(c) + 4, 28, 'church', 0.9)
      for (let i = 0; i < W / 14; i++) { const x = Math.floor(hash(i, 61) * W), w = 13 + Math.floor(hash(i, 62) * 5); if (free(x, w * 0.6)) { house(x, this.mid(x) + 4 + Math.floor(hash(i, 63) * 4), w, 'house', 0.1 + hash(i, 64) * 0.7); if (i % 3 === 0) this.smoke.push([x + 3, this.mid(x) - w + 3]) } }
    }
    for (let i = 0; i < W / 8; i++) {
      const x = Math.floor(hash(i, 11) * W), roll = hash(i, 12), kind: Plant = roll < 0.35 ? 'pine' : roll < 0.7 ? 'oak' : roll < 0.9 ? 'bush' : 'hay', w = kind === 'bush' || kind === 'hay' ? 9 : 13 + Math.floor(hash(i, 13) * 11)
      if (free(x, w * 0.4)) plant(x, this.mid(x) + 4, w, kind)
    }
    // A few that nobody has counted yet.
    for (let i = 0; i < W / (day === 1 ? 60 : 26); i++) { const x = Math.floor(hash(i, 81) * W); if (free(x, 4)) { const img = dim(sheep(7, 3, 0, i % 2 ? 'l' : 'r', false)); g.drawImage(img, x - 3, this.mid(x) + 1) } }
  }

  /** Sheep as far as the eye can see, one round back beside another. */
  private flock(g: CanvasRenderingContext2D, top: (x: number) => number, size: number, white: string, shade: string, face: string) {
    const { W } = this
    for (let row = 0; row < 14; row++) for (let x = -size + (row % 2) * (size >> 1); x < W + size; x += size) {
      const y = top(Math.max(0, Math.min(W - 1, x))) + row * Math.round(size * 0.55), r = size * 0.62
      for (let j = -Math.round(r * 0.7); j <= r; j++) { const half = Math.round(Math.sqrt(Math.max(0, r * r - j * j * 1.7))); g.fillStyle = j > r * 0.2 ? shade : white; g.fillRect(x - half, y + j, half * 2, 1) }
      if (hash(x + 50, row) > 0.4) { g.fillStyle = face; const s = Math.max(2, Math.round(size * 0.24)); g.fillRect(x + (hash(x, row) > 0.5 ? Math.round(r * 0.6) : -Math.round(r * 0.6) - s), y - 1, s, s) }
    }
  }

  private paintGround(g: CanvasRenderingContext2D) {
    const { W, H, floor, day } = this, wool = day === 3, last = day === 4
    g.fillStyle = last ? '#1b1f3e' : wool ? '#262d58' : '#232c56'; g.fillRect(0, floor, W, H - floor)
    g.fillStyle = last ? '#252a50' : wool ? '#454c80' : '#36427a'; g.fillRect(0, floor, W, 1)
    // The path they come along, worn into the grass.
    if (!wool) for (let x = 0; x < W; x++) { const wide = 5 + Math.round(noise(x / 9, 2) * 2); for (let k = 1; k < wide; k++) { g.fillStyle = hash(x, k) > 0.85 ? (last ? '#262a4c' : '#3b4577') : last ? '#202444' : '#2d3767'; g.fillRect(x, floor + k, 1, 1) } }
    if (wool) {
      // They sleep where there is room, the near ones larger.
      const all: [number, number, number, number][] = []
      for (let y = floor + 13, w = 13, row = 0; y < H + 24; y += w * 0.5, w += 1.7, row++) for (let x = -w * hash(row, 3); x < W + w; x += w * (0.85 + hash(Math.floor(x), row) * 0.5)) all.push([x, y + (hash(Math.floor(x), row + 40) - 0.5) * w * 0.45, w, hash(Math.floor(x), row + 80)])
      all.sort((a, b) => a[1] - b[1])
      for (const [x, y, w, k] of all) { const img = dim(sheep(Math.round(w * (0.92 + k * 0.16)), 3, 0, k > 0.86 ? 'f' : k > 0.43 ? 'l' : 'r', false)); g.drawImage(img, Math.round(x - img.width / 2), Math.round(y - img.height)) }
      return
    }
    const light = last ? '#262b52' : '#303b6e', dark = last ? '#15182f' : '#1c2448'
    for (let i = 0; i < (W * (H - floor)) / 85; i++) {
      const y = floor + 9 + Math.floor(hash(i, 91) ** 0.8 * (H - floor)), x = Math.floor(hash(i, 92) * W), tall = 2 + Math.floor((y - floor) / 24), roll = hash(i, 93)
      g.fillStyle = roll > 0.4 ? light : dark
      // Blades leaning away from each other.
      for (let k = 0; k < tall; k++) { const lean = k > tall * 0.5 ? 1 : 0; g.fillRect(x - 1 - lean, y - k, 1, 1); g.fillRect(x + 1 + lean, y - k, 1, 1); g.fillRect(x, y - k - (tall > 3 ? 1 : 0), 1, 1) }
      if (!last && roll > 0.88) { g.fillStyle = ['#8a86b8', '#a08fae', '#b0a878'][i % 3]; g.fillRect(x, y - tall - 1, 1, 1); g.fillRect(x - 1, y - tall, 3, 1) }
    }
  }

  /** `sleepy` goes from 0 to 1 as the count goes on, and the windows go dark one after another. */
  draw(ctx: CanvasRenderingContext2D, dt: number, floor: number, lift: number, sleepy: number) {
    const { width: W, height: H } = ctx.canvas, rest = floor - lift
    if (W !== this.W || H !== this.H || rest !== this.floor) this.build(W, H, rest)
    this.clock += dt
    const { clock, day } = this, up = Math.round(lift * 0.45)
    ctx.drawImage(this.sky, 0, 0)
    for (const [x, y, k] of this.stars) {
      const glow = Math.sin(clock * 0.9 + k * 7)
      ctx.fillStyle = k > 8.2 ? '#ffe9b0' : glow > 0.2 ? '#c9cdf0' : '#7f86ba'
      ctx.fillRect(x, y, 1, 1)
      if (k > 8.2 && glow > 0) { ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3) }
    }
    // Now and then one falls.
    const fall = clock % 11
    if (day < 4 && fall > 4 && fall < 4.7) {
      const n = Math.floor(clock / 11), k = (fall - 4) / 0.7, x = W * (0.15 + hash(n, 1) * 0.5) + k * 60, y = 8 + hash(n, 2) * rest * 0.25 + k * 22
      for (let i = 0; i < 9; i++) { ctx.fillStyle = `rgba(230,232,255,${((1 - i / 9) * (1 - k)).toFixed(2)})`; ctx.fillRect(Math.round(x - i * 2), Math.round(y - i * 0.75), 2, 1) }
    }
    if (day < 4) for (let i = 0; i < 3; i++) {
      const wide = 34 + i * 13, x = Math.round(((clock * (1.1 + i * 0.5) + hash(i, 4) * (W + wide)) % (W + wide * 2)) - wide), y = Math.round(rest * (0.16 + i * 0.13))
      ctx.fillStyle = 'rgba(108,118,176,.2)'
      ctx.fillRect(x, y, wide, 3); ctx.fillRect(x + 6, y - 2, wide - 18, 2); ctx.fillRect(x + 10, y + 3, wide - 16, 2)
    }
    ctx.drawImage(this.hills, 0, up)
    ctx.fillStyle = '#ffd766'
    for (const l of this.lamps) if (l.off > sleepy) ctx.fillRect(l.x, l.y + up, l.w, l.w)
    for (const [x, y] of this.smoke) for (let i = 0; i < 4; i++) {
      const k = (clock * 0.13 + i / 4 + x * 0.13) % 1
      ctx.fillStyle = `rgba(150,158,205,${(0.4 * (1 - k)).toFixed(2)})`
      ctx.fillRect(Math.round(x + k * 7 + Math.sin(k * 8 + i)), Math.round(y - k * 17) + up, k > 0.4 ? 2 : 1, k > 0.4 ? 2 : 1)
    }
    ctx.fillStyle = '#c9cdf0'
    for (const [x, y, k] of this.eyes) if ((clock + k * 3) % 5 > 0.18 && clock > k * 0.6) { ctx.fillRect(x, y + up, 1, 1); ctx.fillRect(x + 3, y + up, 1, 1) }
    ctx.drawImage(this.ground, 0, lift)
  }
}
