// Pixel art, drawn by code so every zoom level gets its own crisp version.

import { rules } from './act.ts'

type Ctx = CanvasRenderingContext2D
/** How odd the sheep look. `stare` turns every one of them to face the player, and `plain` makes them ordinary again. */
export const mood = { stare: false, plain: false }
const oddity = () => (mood.plain ? '' : rules.round > 1 || rules.pacts.length ? `${rules.round}${rules.pacts.join()}` : '')
const cache = new Map<string, HTMLCanvasElement>()

/** A drawing made once and kept under its name. */
export function make(key: string, w: number, h: number, draw: (c: Ctx) => void) {
  let c = cache.get(key)
  if (!c) {
    c = document.createElement('canvas')
    c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h))
    draw(c.getContext('2d')!)
    cache.set(key, c)
  }
  return c
}

function blob(c: Ctx, cx: number, cy: number, rx: number, ry: number, color: string, shade?: string) {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
    const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry
    if (dx * dx + dy * dy > 1) continue
    c.fillStyle = shade && dy + dx * -0.25 > 0.38 ? shade : color
    c.fillRect(x, y, 1, 1)
  }
}
/** A filled circle. */
export function disc(c: Ctx, x: number, y: number, r: number, color: string) {
  c.fillStyle = color
  for (let j = -Math.round(r); j <= r; j++) { const w = Math.round(Math.sqrt(Math.max(0, r * r - j * j))); c.fillRect(Math.round(x) - w, Math.round(y) + j, w * 2 + 1, 1) }
}
const box = (c: Ctx, x: number, y: number, w: number, h: number, color: string) => {
  c.fillStyle = color
  c.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)))
}

/** coat 0..3, pose 0 or 1 for the legs, look: 'l' | 'r' | 'f' (at you) */
export function sheep(w: number, coat: number, pose: number, look: string, black: boolean) {
  if (mood.stare) look = 'f'
  // 0 shorn, 1 and 2 growing, 3 full and ready to cut. Only a full fleece is white and round.
  const id = ((w * 4 + coat) * 2 + pose) * 6 + (look === 'l' ? 0 : look === 'r' ? 1 : 2) * 2 + (black ? 1 : 0)
  return (flock[id] ??= sheepArt(w, coat, pose, look, black))
}
// Asked for thousands of times a frame, so these are found by number.
const flock: HTMLCanvasElement[] = []
let flockOf = ''
/** The drawings change with the round, so the quick list starts over. */
export function moult() { const now = oddity(); if (now !== flockOf) { flockOf = now; flock.length = 0 } }
/** What the pacts have done to them, drawn as if they faced right, or with `front` at the player. */
function marks(c: Ctx, w: number, h: number, front: boolean, made: string[]) {
  const b = (x: number, y: number, bw: number, bh: number, color: string) => box(c, w * x, h * y, w * bw, h * bh, color), fx = front ? 0.46 : 0.84, skin = '#e6b28c'
  if (made.includes('legs')) for (const x of [0.08, 0.26, 0.44, 0.6, 0.74]) b(x, 0.62, 0.07, 0.38, '#332d3b')
  if (made.includes('hands')) for (const x of [0.17, 0.6]) { b(x, 0.6, 0.1, 0.34, skin); b(x - 0.05, 0.88, 0.22, 0.1, skin); b(x - 0.05, 0.96, 0.05, 0.06, skin); b(x + 0.04, 0.96, 0.05, 0.06, skin); b(x + 0.13, 0.96, 0.05, 0.06, skin) }
  if (made.includes('heads')) {
    const x = front ? 0.82 : 0.1
    blob(c, w * x, h * 0.32, w * 0.13, h * 0.2, '#332d3b')
    if (front) { b(x - 0.08, 0.24, 0.05, 0.07, '#f7f4ea'); b(x + 0.04, 0.24, 0.05, 0.07, '#f7f4ea') } else b(x - 0.06, 0.24, 0.05, 0.07, '#f7f4ea')
  }
  if (made.includes('hole')) c.clearRect(Math.round(w * 0.32), Math.round(h * (front ? 0.66 : 0.3)), Math.max(1, Math.round(w * 0.22)), Math.max(1, Math.round(h * 0.18)))
  if (made.includes('blind')) blob(c, w * fx, h * 0.4, w * (front ? 0.17 : 0.13), h * (front ? 0.25 : 0.2), '#d9cfc6')
  if (made.includes('mouth')) {
    const x = front ? 0.3 : 0.2, y = front ? 0.52 : 0.44, wide = front ? 0.32 : 0.42
    b(x, y, wide, 0.2, '#7a1f2b')
    for (let k = 0; k < 4; k++) { b(x + (k * wide) / 4 + 0.01, y, wide / 7, 0.06, '#f7f4ea'); b(x + (k * wide) / 4 + 0.04, y + 0.15, wide / 7, 0.05, '#f7f4ea') }
  }
  if (made.includes('calm')) { const x = front ? 0.38 : 0.36; b(x, 0.04, 0.17, 0.17, '#f7f4ea'); b(x + 0.05, 0.07, 0.07, 0.11, '#c23a3a') }
  if (made.includes('debt')) { const x = front ? 0.66 : 0.68; b(x, 0.5, 0.14, 0.2, '#f7c531'); b(x + 0.05, 0.54, 0.04, 0.1, '#8c5a34') }
  if (made.includes('candle')) { const x = front ? 0.44 : 0.8; b(x, 0.04, 0.07, 0.2, '#f7f4ea'); b(x, 0, 0.07, 0.07, '#ffb13d') }
}
function sheepArt(w: number, coat: number, pose: number, look: string, black: boolean) {
  const odd = oddity(), made = odd ? rules.pacts : [], round = odd ? rules.round : 1
  const h = Math.max(4, Math.round(w * 0.8))
  return make(`s${w},${coat},${pose},${look},${black},${odd}`, w, h, (c) => {
    if (look === 'l') { c.translate(w, 0); c.scale(-1, 1) }
    const face = round > 2 ? (black ? '#8c5f48' : '#e6b28c') : black ? '#e9e2d6' : '#332d3b', leg = round > 2 ? face : black ? '#1b1820' : '#4a404e'
    const wool = coat === 3 ? (black ? '#38323f' : '#f7f4ea') : coat ? (black ? '#4c4450' : '#dccfbf') : black ? '#6b5a5e' : '#e8bda9'
    const shade = coat === 3 ? (black ? '#26212c' : '#c9c6d3') : coat ? (black ? '#3a333f' : '#b5a596') : black ? '#54464b' : '#c9957f'
    const size = [0.64, 0.74, 0.85, 1.05][coat]
    const legW = w * 0.09, top = h * 0.6, step = pose ? w * 0.05 : 0
    for (const [x, d] of [[0.2, 1], [0.32, -1], [0.55, 1], [0.66, -1]])
      if (w > 9 || d > 0) box(c, w * x + d * step, top, legW, h - top, leg)
    blob(c, w * 0.44, h * 0.42, w * 0.41 * size, h * 0.39 * size, wool, shade)
    if (look === 'f') {
      blob(c, w * 0.46, h * 0.42, w * 0.17, h * 0.25, face)
      if (w >= 9) {
        const e = Math.max(1, w * (round > 1 ? 0.075 : 0.06)), eye = round > 2 || black ? '#1b1820' : '#f7f4ea'
        box(c, w * 0.46 - e * 1.6, h * 0.34, e, e, eye); box(c, w * 0.46 + e * 0.7, h * 0.34, e, e, eye)
        if (round < 3) { box(c, w * 0.2, h * 0.27, w * 0.12, h * 0.08, face); box(c, w * 0.6, h * 0.27, w * 0.12, h * 0.08, face) }
        // A smile, which sheep do not have.
        if (round > 1) box(c, w * 0.37, h * 0.53, w * 0.18, h * 0.06, round > 2 ? '#a8584a' : '#f7f4ea')
        if (round > 2) box(c, w * 0.32, h * 0.14, w * 0.28, h * 0.1, '#5d4337')
        marks(c, w, h, true, made)
      }
      return
    }
    blob(c, w * 0.84, h * 0.4, w * 0.13, h * 0.2, face)
    if (w >= 14) {
      box(c, w * 0.7, h * 0.24, w * 0.12, h * 0.08, face)
      box(c, w * 0.85, h * 0.32, w * 0.05, w * 0.05, round > 2 || black ? '#1b1820' : '#f7f4ea')
      if (round > 1) box(c, w * 0.88, h * 0.48, w * 0.09, h * 0.05, round > 2 ? '#a8584a' : '#f7f4ea')
      if (round > 2) box(c, w * 0.72, h * 0.16, w * 0.2, h * 0.1, '#5d4337')
    }
    if (w >= 9) marks(c, w, h, false, made)
  })
}

/** Someone looking after the flock. By the third round it is one of them, on two legs. */
export function person(h: number) {
  const w = h * 0.6, odd = mood.plain ? 1 : rules.round
  return make(`p${h},${odd}`, w, h, (c) => {
    if (odd > 1) {
      box(c, w * 0.24, h * 0.7, w * 0.14, h * 0.3, '#332d3b'); box(c, w * 0.62, h * 0.7, w * 0.14, h * 0.3, '#332d3b')
      if (odd > 2) blob(c, w * 0.5, h * 0.54, w * 0.46, h * 0.22, '#f7f4ea', '#c9c6d3'); else box(c, w * 0.12, h * 0.34, w * 0.76, h * 0.38, '#b8433a')
      box(c, w * 0.3, h * 0.14, w * 0.4, h * 0.24, '#332d3b'); box(c, w * 0.12, h * 0.2, w * 0.76, h * 0.05, '#332d3b')
      box(c, w * 0.36, h * 0.2, w * 0.1, h * 0.06, '#f7f4ea'); box(c, w * 0.56, h * 0.2, w * 0.1, h * 0.06, '#f7f4ea')
      box(c, w * 0.05, h * 0.1, w * 0.9, h * 0.06, '#d9b45a'); box(c, w * 0.26, 0, w * 0.48, h * 0.12, '#d9b45a')
      return
    }
    box(c, w * 0.2, h * 0.65, w * 0.22, h * 0.35, '#3b3550'); box(c, w * 0.58, h * 0.65, w * 0.22, h * 0.35, '#3b3550')
    box(c, w * 0.12, h * 0.34, w * 0.76, h * 0.36, '#b8433a')
    box(c, w * 0.26, h * 0.14, w * 0.48, h * 0.2, '#e6b28c')
    box(c, w * 0.05, h * 0.1, w * 0.9, h * 0.08, '#d9b45a'); box(c, w * 0.26, 0, w * 0.48, h * 0.12, '#d9b45a')
  })
}

export type Plant = 'oak' | 'fruit' | 'pine' | 'bush' | 'hay'
export function tree(w: number, kind: Plant = 'oak') {
  const h = kind === 'pine' ? w * 1.5 : kind === 'bush' ? w * 0.7 : kind === 'hay' ? w * 0.75 : w * 1.2
  return make(`t${w},${kind}`, w, h, (c) => {
    if (kind === 'bush') {
      blob(c, w * 0.32, w * 0.42, w * 0.3, w * 0.27, '#4a8449', '#33633f'); blob(c, w * 0.66, w * 0.36, w * 0.33, w * 0.33, '#4a8449', '#33633f')
      blob(c, w * 0.6, w * 0.22, w * 0.14, w * 0.1, '#669e54')
      return
    }
    if (kind === 'hay') {
      blob(c, w * 0.5, w * 0.38, w * 0.48, w * 0.36, '#d8b45c', '#b08c44')
      blob(c, w * 0.5, w * 0.38, w * 0.24, w * 0.18, '#c49f4e'); blob(c, w * 0.5, w * 0.38, w * 0.1, w * 0.08, '#a07c3a')
      return
    }
    if (kind === 'pine') {
      box(c, w * 0.43, w * 1.25, w * 0.14, w * 0.25, '#5d4337')
      for (let k = 0; k < 3; k++) for (let y = Math.round(w * k * 0.34); y < w * (k * 0.34 + 0.62); y++) {
        const half = w * (0.05 + (0.3 + k * 0.07) * ((y - w * k * 0.34) / (w * 0.62)))
        box(c, w / 2 - half, y, half * 2, 1, '#2f6650'); box(c, w / 2 + half * 0.2, y, half * 0.8, 1, '#255243')
        if (y > w * (k * 0.34 + 0.55)) box(c, w / 2 - half, y, half * 2, 1, '#1f473c')
      }
      return
    }
    box(c, w * 0.43, w * 0.75, w * 0.14, w * 0.42, '#5d4337')
    blob(c, w * 0.5, w * 0.45, w * 0.48, w * 0.44, '#3f7a45', '#2d5d3d')
    blob(c, w * 0.4, w * 0.32, w * 0.2, w * 0.14, '#5a9650')
    if (kind === 'fruit') for (const [x, y] of [[0.3, 0.5], [0.62, 0.34], [0.55, 0.62], [0.78, 0.52]]) box(c, w * x, w * y, w * 0.07, w * 0.07, '#d9483b')
  })
}
/** A dish with legs of wire and a light that blinks. */
export function satellite(lit: boolean) {
  return make(`sat${lit}`, 9, 9, (c) => {
    box(c, 0, 4, 3, 2, '#5a78c8'); box(c, 6, 4, 3, 2, '#5a78c8'); box(c, 3, 3, 3, 4, '#c9c6d3'); box(c, 3, 3, 3, 1, '#f7f4ea')
    box(c, 4, 1, 1, 2, '#9aa3b5'); box(c, 4, 0, 1, 1, lit ? '#ff6a5a' : '#6b3a44'); box(c, 4, 7, 1, 2, '#9aa3b5')
  })
}
export function duck(w: number, left: boolean, drake: boolean) {
  return make(`d${w},${left},${drake}`, w, w * 0.8, (c) => {
    if (left) { c.translate(w, 0); c.scale(-1, 1) }
    blob(c, w * 0.42, w * 0.55, w * 0.42, w * 0.25, drake ? '#b9b2a4' : '#f7f4ea', drake ? '#8d8478' : '#c9c6d3')
    box(c, w * 0.6, w * 0.08, w * 0.25, w * 0.42, drake ? '#2f6650' : '#f7f4ea')
    box(c, w * 0.85, w * 0.24, w * 0.15, w * 0.12, '#e8973d')
  })
}

export type Building = 'home' | 'farm' | 'church' | 'school' | 'house' | 'stand' | 'station' | 'hospital' | 'hangar'
const ROOF: Record<Building, string> = { home: '#b5493d', farm: '#7d4a3a', church: '#4c5570', school: '#3d6a78', house: '#a3603c', stand: '#3f6fa0', station: '#5a4a44', hospital: '#8fa3ad', hangar: '#6c7480' }

/** Windows are left to the caller, which lights them after dark. */
export function building(kind: Building, w: number) {
  return make(`b${kind}${w}`, w, w, (c) => {
    const wall = kind === 'farm' ? '#a83f35' : kind === 'church' ? '#c8c6c0' : kind === 'station' ? '#b5714f' : kind === 'hospital' ? '#f2f1ec' : kind === 'hangar' ? '#aab1b8' : '#eadfc8'
    if (kind === 'home') { box(c, w * 0.7, w * 0.12, w * 0.12, w * 0.3, '#8f6a5a'); box(c, w * 0.68, w * 0.1, w * 0.16, w * 0.05, '#6f5044') }
    box(c, w * 0.1, w * 0.52, w * 0.8, w * 0.46, wall)
    box(c, w * 0.1, w * 0.52, w * 0.8, w * 0.05, 'rgba(30,25,50,.25)')
    for (let y = Math.round(w * 0.22); y < w * 0.53; y++) {
      const k = (y - w * 0.22) / (w * 0.31), half = w * (0.26 + 0.24 * k)
      box(c, w / 2 - half, y, half * 2, 1, ROOF[kind])
    }
    if (kind === 'church') { box(c, w * 0.4, w * 0.1, w * 0.2, w * 0.5, wall); box(c, w * 0.36, w * 0.08, w * 0.28, w * 0.08, ROOF.church); box(c, w * 0.48, 0, w * 0.05, w * 0.1, '#332d3b') }
    if (kind === 'school') box(c, w * 0.44, w * 0.1, w * 0.12, w * 0.16, '#d9b45a')
    if (kind === 'station') { box(c, w * 0.4, w * 0.04, w * 0.2, w * 0.4, wall); box(c, w * 0.37, 0, w * 0.26, w * 0.07, ROOF.station); box(c, w * 0.44, w * 0.13, w * 0.12, w * 0.12, '#f7f4ea') }
    if (kind === 'hospital') { box(c, w * 0.22, w * 0.1, w * 0.56, w * 0.44, wall); box(c, w * 0.22, w * 0.1, w * 0.56, w * 0.04, ROOF.hospital); box(c, w * 0.46, w * 0.2, w * 0.08, w * 0.24, '#3f7fb0'); box(c, w * 0.38, w * 0.28, w * 0.24, w * 0.08, '#3f7fb0') }
    if (kind === 'stand') for (let k = 0; k < 4; k++) box(c, w * (0.14 + k * 0.2), w * 0.06, w * 0.03, w * 0.18, '#f7f4ea')
    if (kind === 'hangar') { box(c, w * 0.26, w * 0.62, w * 0.48, w * 0.36, '#4a5058'); return }
    box(c, w * 0.43, w * 0.74, w * 0.15, w * 0.24, '#4a3530')
    for (const [x, y] of WINDOWS) box(c, w * x, w * y, w * 0.12, w * 0.12, '#5b7186')
  })
}
export const WINDOWS = [[0.2, 0.68], [0.68, 0.68]]

/** A sheep split in two, so its fleece can be filled with something else. */
export function hollow(w: number, pose: number, look: string) {
  const whole = sheep(w, 3, pose, look, false)
  const part = (name: string, wool: boolean) => make(`h${name}${w},${pose},${look}`, whole.width, whole.height, (c) => {
    c.drawImage(whole, 0, 0)
    const img = c.getImageData(0, 0, whole.width, whole.height), d = img.data
    for (let i = 0; i < d.length; i += 4) if ((d[i] > 190 && d[i + 1] > 190) !== wool) d[i + 3] = 0
    c.putImageData(img, 0, 0)
  })
  return { fleece: part('f', true), rest: part('r', false) }
}

/** A black and white sheepdog, `w` pixels from nose to tail, or one that is white all over. */
export function dog(w: number, pose: number, left: boolean, pale = false) {
  const step = pose ? 0.05 : -0.05
  return make(`dog ${w} ${pose} ${left} ${pale}`, w, w * 0.64, (g) => {
    for (let j = 0; j < g.canvas.height; j++) for (let i = 0; i < w; i++) {
      const x = (i + 0.5) / w, y = (j + 0.5) / w
      const body = ((x - 0.41) / 0.28) ** 2 + ((y - 0.33) / 0.13) ** 2 < 1, head = Math.hypot(x - 0.75, y - 0.2) < 0.12, nose = x > 0.8 && x < 0.97 && y > 0.18 && y < 0.28
      const ear = x > 0.66 && x < 0.75 && y > 0.02 && y < 0.16, neck = x > 0.56 && x < 0.74 && y > 0.2 && y < 0.38, tail = x > 0.01 && x < 0.2 && Math.abs(y - (0.1 + x * 0.95)) < 0.06
      const leg = y > 0.4 && y < 0.62 && [0.2 + step, 0.29 - step, 0.52 - step, 0.61 + step].some((l) => Math.abs(x - l) < Math.max(0.035, 0.5 / w))
      if (!body && !head && !nose && !ear && !neck && !tail && !leg) continue
      const white = (neck && !head && x > 0.6) || (tail && x < 0.08) || (leg && y > 0.55) || (nose && y > 0.23)
      const dark = (nose && x > 0.91) || Math.hypot(x - 0.78, y - 0.17) < 0.6 / w // the tip of the nose and an eye
      g.fillStyle = pale ? (dark ? '#2a2536' : ear || (body && y > 0.38) || leg ? '#c9c3d6' : '#f7f4ea') : white ? '#f7f4ea' : body && y < 0.27 ? '#3f394d' : '#2a2536'
      g.fillRect(left ? w - 1 - i : i, j, 1, 1)
    }
  })
}

const changed = new Map<string, WeakMap<HTMLCanvasElement, HTMLCanvasElement>>()
/** The same drawing with something done to it, made once. */
function remade(name: string, img: HTMLCanvasElement, extra: number, draw: (c: Ctx, w: number, h: number) => void) {
  let all = changed.get(name)
  if (!all) changed.set(name, (all = new WeakMap()))
  let c = all.get(img)
  if (!c) { c = document.createElement('canvas'); c.width = img.width; c.height = img.height + extra; draw(c.getContext('2d')!, img.width, img.height); all.set(img, c) }
  return c
}
/** Fast asleep: down on the ground, eyes shut, and as blue as the night. */
export const lying = (img: HTMLCanvasElement) => remade('lying', img, 0, (c, w, h) => {
  const legs = Math.max(1, Math.round(h * 0.24))
  c.drawImage(img, 0, 0, w, h - legs, 0, legs, w, h - legs)
  const data = c.getImageData(0, 0, w, h), d = data.data
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const x = (i / 4) % w, face = d[i] < 100, eye = !face && (x > 0 && d[i - 4] < 100 && d[i - 1] > 0) && (x < w - 1 && d[i + 4] < 100 && d[i + 7] > 0); if (eye) { d[i] = 51; d[i + 1] = 45; d[i + 2] = 59 } d[i] *= 0.56; d[i + 1] *= 0.6; d[i + 2] *= 0.84 }
  c.putImageData(data, 0, 0)
})
/** Legs a good deal longer than they were. */
export const tall = (img: HTMLCanvasElement) => { const more = Math.max(1, Math.round(img.width * 0.18)); return remade('tall', img, more, (c, w, h) => { c.drawImage(img, 0, 0); for (let k = 0; k < more; k++) c.drawImage(img, 0, h - 1, w, 1, 0, h + k, w, 1) }) }
/** In a red knitted coat with a pale stripe. */
export const coated = (img: HTMLCanvasElement) => remade('coat', img, 0, (c, w, h) => {
  c.drawImage(img, 0, 0)
  const data = c.getImageData(0, 0, w, h), d = data.data
  for (let i = 0; i < d.length; i += 4) {
    const y = Math.floor(i / 4 / w) / h
    if (d[i] < 150 || d[i + 1] < 150 || y < 0.24) continue
    const [r, g, b] = y > 0.42 && y < 0.54 ? [247, 244, 234] : [201, 66, 56]
    d[i] = r; d[i + 1] = g; d[i + 2] = b
  }
  c.putImageData(data, 0, 0)
})

const paint = (img: HTMLCanvasElement, name: string, change: (d: Uint8ClampedArray, i: number, x: number, y: number) => void) => remade(name, img, 0, (c, w, h) => {
  c.drawImage(img, 0, 0)
  const data = c.getImageData(0, 0, w, h)
  for (let i = 0; i < data.data.length; i += 4) if (data.data[i + 3]) change(data.data, i, (i / 4) % w, Math.floor(i / 4 / w))
  c.putImageData(data, 0, 0)
})
const white = (d: Uint8ClampedArray, i: number) => d[i] > 180 && d[i + 1] > 170
/** Fleece of another color. */
export const dyed = (img: HTMLCanvasElement, [r, g, b]: [number, number, number]) => paint(img, `dye${r}${g}${b}`, (d, i) => { if (white(d, i)) { d[i] *= r / 255; d[i + 1] *= g / 255; d[i + 2] *= b / 255 } })
/** Tight curls all over. */
export const curly = (img: HTMLCanvasElement) => paint(img, 'curl', (d, i, x, y) => { if (white(d, i) && (x + (y % 4 < 2 ? 0 : 2)) % 4 === 0 && y % 2 === 0) { d[i] -= 34; d[i + 1] -= 38; d[i + 2] -= 40 } })
/** A fleece of gold. */
export const gilded = (img: HTMLCanvasElement) => paint(img, 'gild', (d, i) => { if (white(d, i)) { d[i + 1] = Math.round(d[i + 1] * 0.8); d[i + 2] = Math.round(d[i + 2] * 0.24) } })
/** Something worn on the head, which is on the right unless they face left. */
const worn = (name: string, img: HTMLCanvasElement, left: boolean, draw: (box: (x: number, y: number, w: number, h: number, c: string) => void) => void) => remade(name + left, img, 0, (c, w, h) => {
  c.drawImage(img, 0, 0)
  if (left) { c.translate(w, 0); c.scale(-1, 1) }
  draw((x, y, bw, bh, color) => box(c, w * x, h * y, w * bw, h * bh, color))
})
export const horned = (img: HTMLCanvasElement, left: boolean) => worn('horn', img, left, (b) => { b(0.68, 0.12, 0.2, 0.12, '#d9902f'); b(0.64, 0.18, 0.1, 0.24, '#d9902f') })
export const shaded = (img: HTMLCanvasElement, left: boolean) => worn('shades', img, left, (b) => { b(0.7, 0.26, 0.3, 0.07, '#f7c531'); b(0.8, 0.3, 0.2, 0.18, '#111018') })
export const belled = (img: HTMLCanvasElement, left: boolean) => worn('bell', img, left, (b) => { b(0.68, 0.56, 0.12, 0.16, '#f7c531') })
/** Dressed for space: a suit with the fleece bursting out at the top, a pack, and a glass bowl over the head. */
export function astronaut(img: HTMLCanvasElement, left: boolean) {
  const name = `astro${left}`, all = changed.get(name) ?? new WeakMap<HTMLCanvasElement, HTMLCanvasElement>()
  changed.set(name, all)
  const old = all.get(img)
  if (old) return old
  // Room for the bowl in front and above, and the same behind so that the sheep stays in the middle.
  const w = img.width, h = img.height, px = Math.max(1, Math.round(w / 16)), pad = Math.max(1, Math.round(w * 0.12))
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!
  c.width = w + pad * 2; c.height = h + pad
  if (left) { g.translate(c.width, 0); g.scale(-1, 1); g.save(); g.translate(pad + w, pad); g.scale(-1, 1); g.drawImage(img, 0, 0); g.restore() } else g.drawImage(img, pad, pad)
  const data = g.getImageData(0, 0, c.width, c.height), d = data.data, X = (x: number) => (left ? c.width - 1 - x : x)
  const put = (x: number, y: number, [r, gr, b]: number[]) => { const i = (y * c.width + X(x)) * 4; d[i] = r; d[i + 1] = gr; d[i + 2] = b; d[i + 3] = 255 }
  const SUIT = [232, 134, 66], DARK = [184, 92, 48], PALE = [247, 244, 234], BOOT = [201, 198, 211]
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    const i = (y * c.width + X(x)) * 4, u = (x - pad + 0.5) / w, v = (y - pad + 0.5) / h
    if (!d[i + 3]) continue
    if (v > 0.6 && d[i] < 100 && u < 0.76) put(x, y, v > 0.84 ? BOOT : SUIT)
    else if (d[i] > 150 && u < 0.72 && v > 0.36 + (w > 9 ? 0.05 * Math.sin(u * 22) : 0)) put(x, y, w > 9 && Math.abs(u - 0.42) < 0.5 * px / w + 0.02 ? PALE : v > 0.66 ? DARK : SUIT)
  }
  // The bowl, around the head.
  const cx = pad + w * 0.83, cy = pad + h * 0.36, r = Math.max(2.1, w * 0.235)
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    const a = Math.hypot(x + 0.5 - cx, y + 0.5 - cy), i = (y * c.width + X(x)) * 4
    if (a > r) continue
    if (a > r - px) put(x, y, [168, 216, 240])
    else if (!d[i + 3] || (d[i] > 150 && (x - pad + 0.5) / w < (w < 14 ? 1 : 0.74) && d[i + 2] > 150)) put(x, y, [70, 104, 142])
  }
  g.putImageData(data, 0, 0)
  const at = (x: number, y: number, W: number, H: number, color: string) => { g.fillStyle = color; g.fillRect(Math.round(x), Math.round(y), W, H) }
  if (w > 7) at(cx + r * 0.2, cy - r * 0.62, px, px, '#ffffff')
  // The pack, with its little light.
  const pw = Math.max(1, Math.round(w * 0.16)), ph = Math.max(2, Math.round(h * 0.4))
  at(pad - pw * 0.4, pad + h * 0.2, pw, ph, '#8f97ab'); if (w > 9) { at(pad - pw * 0.4, pad + h * 0.2, pw, px, '#d5dae6'); at(pad - pw * 0.4, pad + h * 0.2 + px * 2, px, px, '#ff6a5a') }
  all.set(img, c)
  return c
}
