import { fmt } from './act.ts'
import { thud } from './sound.ts'
import { t } from './i18n.ts'
import { NightScene } from './nightScene.ts'
import { person, sheep } from './sprites.ts'

const $ = <T extends HTMLElement>(q: string) => document.querySelector(q) as T

/** What each night leaves behind, one fixed gift per sleep. The rules for them live in each act. */
const MORNINGS: [string, string][] = [
  ['It all starts over. Two shepherds turned up, and every fleece is worth three.', 'Get up'],
  ['It all starts over. This time twelve shepherds are there from the start, tools and all.', 'Get up'],
  ['This time you did not wake up on the farm. The country and Europe stayed full, and the axes and wells are ready.', 'Get up'],
  ['You did not wake up.', 'Go on'],
]
const CLICKS = 7

interface Jump { ball?: number; worth?: number; at: number; counted: boolean; back: boolean; who: 'sheep' | 'black' | 'person'; frozen?: number }

const TURNS = 16, balls = new Map<string, HTMLCanvasElement>()
/** A ball of sheep holding on to each other, `r` pixels wide each way. Turned a sixteenth at a time, or all of them looking at you. */
function ball(r: number, turn: number, looking: boolean) {
  const key = `${r},${looking ? 'f' : turn}`
  let c = balls.get(key)
  if (c) return c
  c = document.createElement('canvas')
  const size = c.width = c.height = r * 2 + 8, g = c.getContext('2d')!, w = Math.max(9, Math.min(15, Math.round(r * 0.62))), many = Math.round((r / (w * 0.36)) ** 2)
  g.imageSmoothingEnabled = false
  g.translate(size / 2, size / 2)
  g.fillStyle = '#c9c6d3'
  for (let y = -r + 3; y <= r - 3; y++) { const half = Math.round(Math.sqrt((r - 3) ** 2 - y * y)); g.fillRect(-half, y, half * 2, 1) }
  for (let i = many - 1; i >= 0; i--) {
    const a = i * 2.39996 + (turn / TURNS) * Math.PI * 2, d = Math.sqrt((i + 0.5) / many) * (r - w * 0.3), img = sheep(w, 3, i % 2, looking ? 'f' : i % 3 ? 'r' : 'l', false)
    g.save()
    g.translate(Math.round(Math.cos(a) * d), Math.round(Math.sin(a) * d))
    // Those on the outside have their feet in the air.
    if (!looking) g.rotate(Math.round(((d > r * 0.55 ? a - Math.PI / 2 : a * 3) / Math.PI) * 8) * (Math.PI / 8))
    g.drawImage(img, -Math.round(img.width / 2), -Math.round(img.height / 2))
    g.restore()
  }
  // The light stays where it is while the ball turns.
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(52,48,104,.3)'
  for (let y = -r - 4; y <= r + 4; y++) { const edge = Math.sqrt(Math.max(0, r * r - (y + r * 0.3) ** 2)) * 0.94 - r * 0.24, from = Math.round(y > r * 0.68 ? -r : edge); g.fillRect(from, y, size, 1) }
  balls.set(key, c)
  return c
}

/** Counting sheep. Something different goes wrong each night. Resolves with the day that follows. */
export function night(day: number, total: number): Promise<number> {
  const root = $('#night'), canvas = $<HTMLCanvasElement>('#night canvas'), tally = $('#tally')
  const more = $<HTMLButtonElement>('#count'), wake = $('#morning'), up = $<HTMLButtonElement>('#morning button')
  const ctx = canvas.getContext('2d')!, scene = new NightScene(day)
  for (const id of ['#choice', '#asleep']) $(id).hidden = true
  more.textContent = t('Count')
  tally.style.opacity = ''
  root.hidden = false; wake.hidden = true; more.hidden = false; tally.textContent = ''
  more.focus()

  let clicks = 0, n = 0, auto = 0, counting = 0, after = -1, last = performance.now(), raf = 0, bob = 0
  let jumps: Jump[] = [], sent = 0, crushed = 0
  // On the third night there are billions to get through, so they come in balls, each one worth ten of the last.
  const FEW = day === 3 ? 10 ** (CLICKS - 1) : CLICKS
  const jump = (back = false, size = 1) => jumps.push({ ball: day === 3 && size > 0 ? size : undefined, worth: day === 3 && clicks <= CLICKS && !counting ? 10 ** (clicks - 1) : undefined, at: 0, counted: false, back, who: day === 4 ? 'person' : day === 2 && ++sent % 9 === 4 ? 'black' : 'sheep' })
  const show = (v: number) => { n = v; tally.textContent = fmt(v) }

  return new Promise((done) => {
    const click = () => {
      if (after >= 0 || clicks >= CLICKS) return
      clicks++
      // On the fourth night nobody is left for the last one, so it is you who jumps.
      if (day !== 4 || clicks < CLICKS) jump(false, clicks > 1 ? 0.36 + (clicks / CLICKS) * 0.24 : 0)
      if (clicks === CLICKS) more.hidden = true
    }
    const end = () => {
      cancelAnimationFrame(raf)
      root.removeEventListener('click', click)
      const [text, button] = MORNINGS[day - 1]
      $('#morning p').textContent = t(text)
      up.textContent = t(button)
      wake.hidden = false
      up.focus()
      up.onclick = () => { root.hidden = true; done(day + 1) }
    }
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now
      const W = Math.ceil(innerWidth / 4), H = Math.ceil(innerHeight / 4)
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H }
      const lift = bob ? Math.sin(Math.min(1, bob) * Math.PI) * innerHeight * 0.09 : 0
      const rest = Math.round(H * 0.66), floor = Math.round(rest + lift), mid = W >> 1, w = 30
      scene.draw(ctx, dt, floor, floor - rest, counting / 14)
      const widest = Math.min(46, W * 0.27, floor * 0.27)
      if (crushed) {
        crushed += dt
        // What is left of the fence.
        ctx.fillStyle = '#8f8aa6'
        for (const [x, y, l] of [[-22, 1, 13], [-6, 3, 16], [13, 0, 12]]) ctx.fillRect(mid + x, floor + y, l, 2)
        ctx.fillRect(mid - 13, floor - 5, 3, 8); ctx.fillRect(mid + 11, floor - 3, 3, 6)
      } else {
        ctx.fillStyle = '#8f8aa6'
        for (const x of [-12, 0, 12]) ctx.fillRect(mid + x - 1, floor - 17, 3, 20)
        ctx.fillRect(mid - 17, floor - 13, 35, 2); ctx.fillRect(mid - 17, floor - 6, 35, 2)
      }

      const drowsy = clicks >= CLICKS && day !== 4 && !jumps.some((j) => j.frozen !== undefined)
      if (drowsy && after < 0) {
        counting += dt
        // The count runs away over fourteen seconds, however large the flock.
        const k = Math.min(1, counting / 14), speed = day === 3 ? 0.9 + 4 * k * k : 1.2 + 18 * k * k
        if (k < 1 || n < total) for (auto += speed * dt; auto >= 1; auto--) jump(false, 0.6 + 0.4 * k)
        if (n >= Math.min(total, FEW)) show(Math.max(n, Math.min(total, Math.round(FEW * (Math.max(FEW, total) / FEW) ** (k ** 1.4)))))
        if (k >= 1) { show(total); after = 0 }
      }
      for (const j of jumps) {
        if (j.frozen === undefined) j.at += dt / 1.7
        else j.frozen += dt
        if (j.at > 0.5 && !j.counted) { j.counted = true; if (j.worth) show(Math.max(n, Math.min(total, j.worth))); else if (n < CLICKS && day !== 3) show(n + 1) }
        const k = j.back ? 1 - j.at : j.at
        const x = W + w - k * (W + w * 2), near = Math.max(0, 1 - ((x - mid) / 48) ** 2)
        if (j.ball) {
          const r = Math.max(8, Math.round((widest * j.ball) / 3) * 3), looking = (j.frozen ?? 0) > 1.6, turn = ((Math.floor((-(k * (W + w * 2)) / r / Math.PI / 2) * TURNS) % TURNS) + TURNS) % TURNS
          if (!crushed && j.ball > 0.8 && x < mid + r * 0.5) { crushed = 0.001; thud() }
          const img = ball(r, TURNS - 1 - turn, looking), hop = crushed ? Math.abs(Math.sin(j.at * 18)) * 3 : near * (20 + r * 0.1)
          ctx.drawImage(img, Math.round(x - img.width / 2), Math.round(floor + 6 - img.height - hop))
          continue
        }
        const pose = near > 0 ? 1 : Math.floor(j.at * 16) % 2
        const img = j.who === 'person' ? person(34) : sheep(w, 3, pose, (j.frozen ?? 0) > 1.6 ? 'f' : j.back ? 'r' : 'l', j.who === 'black')
        ctx.drawImage(img, Math.round(x - img.width / 2), Math.round(floor + 3 - img.height - near * 27))
      }
      jumps = jumps.filter((j) => j.at < 1)

      if (day === 4) {
        // Tonight they are the ones lying down to count.
        for (let i = 0; i < 5; i++) { const img = sheep(w, 3, 0, 'f', false); ctx.drawImage(img, mid - 78 + i * 32, floor + 9 + (i % 2) * 4); ctx.fillStyle = '#1b1f3e'; ctx.fillRect(mid - 78 + i * 32, floor + 9 + (i % 2) * 4 + 16, w, 10) }
        if (clicks === CLICKS && !jumps.length && !bob) bob = 0.0001
        if (bob) { bob += dt / 1.8; if (bob > 0.5 && n < CLICKS && !jumps.length) show(n + 1); if (bob >= 1 && n >= CLICKS && after < 0) after = 0 }
      }
      if (after >= 0) {
        after += dt
        if (day === 1) {
          const walk = Math.min(1, Math.max(0, after - 2.6) / 4)
          const img = sheep(w, 3, walk < 1 ? Math.floor(after * 4) % 2 : 0, walk < 1 ? 'l' : 'f', false)
          if (walk > 0) ctx.drawImage(img, Math.round(W + w - walk * (W / 2 + w - 40) - w / 2), floor + 3 - img.height)
          if (after > 9 && n === total) show(total + 1)
          if (after > 12) return end()
        } else if (day === 2) {
          // They all come back.
          const k = Math.min(1, Math.max(0, after - 2) / 7)
          if (k > 0 && k < 1) for (auto += 14 * dt; auto >= 1; auto--) jump(true)
          if (k > 0) show(Math.max(0, Math.round(total ** (1 - k)) - (k >= 1 ? 1 : 0)))
          if (after > 12) return end()
        } else if (day === 3) {
          if (after > 0.4) for (const j of jumps) j.frozen ??= 0
          if (after > 3.4 && tally.textContent) tally.textContent = ''
          if (after > 6) return end()
        } else if (after > 2.5) return end()
      }
      raf = requestAnimationFrame(frame)
    }
    root.addEventListener('click', click)
    raf = requestAnimationFrame(frame)
  })
}
