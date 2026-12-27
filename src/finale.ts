import { fmt } from './act.ts'
import { darken, fence } from './bedroom.ts'
import { t as text } from './i18n.ts'
import { sheep } from './sprites.ts'

const $ = <T extends HTMLElement>(q: string) => document.querySelector(q) as T

/** What is left once everything has fallen in: a fence, and whoever has been counting. */
export function finale(): Promise<'jump' | 'stay'> {
  const { canvas, ctx, tally, choice } = darken(), jump = $<HTMLButtonElement>('#jump'), stay = $<HTMLButtonElement>('#stay')
  jump.textContent = text('Jump'); stay.hidden = false; stay.textContent = text('Stay')

  return new Promise((done) => {
    let t = -2.5, last = performance.now(), chosen: 'jump' | 'stay' | null = null, since = 0, raf = 0
    const pick = (c: 'jump' | 'stay') => () => { if (chosen) return; chosen = c; since = 0; choice.hidden = true }
    jump.onclick = pick('jump'); stay.onclick = pick('stay')
    const end = () => { cancelAnimationFrame(raf); tally.style.opacity = ''; done(chosen!) }
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now
      t += dt; since += dt
      const W = (canvas.width = Math.ceil(innerWidth / 4)), H = (canvas.height = Math.ceil(innerHeight / 4))
      const floor = Math.round(H * 0.66), mid = W >> 1, w = 30
      ctx.fillStyle = '#05040c'; ctx.fillRect(0, 0, W, H)
      // Black first. Then the room comes back, slowly.
      const shown = Math.max(0, Math.min(1, t / 2)) * (chosen === 'jump' ? Math.max(0, 1 - Math.max(0, since - 3) / 4) : 1)
      ctx.globalAlpha = shown
      ctx.fillStyle = '#161c3a'; ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = '#232c56'; ctx.fillRect(0, floor, W, H - floor)
      fence(ctx, mid, floor)
      const hop = (k: number) => {
        const x = W + w - k * (W + w * 2), near = Math.max(0, 1 - ((x - mid) / 48) ** 2)
        return [x, near * 27, near > 0 ? 1 : Math.floor(k * 16) % 2]
      }
      const draw = (x: number, up: number, pose: number, look: string) => { const img = sheep(w, 3, pose, look, false); ctx.drawImage(img, Math.round(x - w / 2), Math.round(floor + 3 - img.height - up)) }
      // Three go ahead of you. Someone counts them, and it is not you.
      let n = 0
      for (let i = 0; i < 3; i++) {
        const k = (t - 2.5 - i * 2) / 2.2
        if (k > 0.5) n = 998 + i
        if (k > 0 && k < 1) { const [x, up, pose] = hop(k); draw(x, up, pose, 'l') }
      }
      const come = Math.max(0, Math.min(1, (t - 8.5) / 3)), here = mid + Math.min(40, mid - 16)
      if (come > 0 && chosen !== 'jump') draw(W + w - (W + w - here) * come, 0, come < 1 ? Math.floor(t * 4) % 2 : 0, come < 1 ? 'l' : 'f')
      if (t > 12.5 && !chosen && choice.hidden) { choice.hidden = false; $('#choice p').textContent = text('It is your turn.'); choice.tabIndex = -1; choice.focus({ preventScroll: true }) }
      if (chosen === 'jump') {
        const k = Math.min(1, since / 1.6), x = here + (-w - here) * k, near = Math.max(0, 1 - ((x - mid) / 48) ** 2)
        if (k < 1) draw(x, near * 27, 1, 'l')
        if (k > 0.35) n = 1001
        if (since > 7.5) return end()
      } else if (chosen === 'stay' && since > 2.5) return end()
      ctx.globalAlpha = 1
      const label = n ? fmt(n) : ''
      if (tally.textContent !== label) tally.textContent = label
      tally.style.opacity = String(shown)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
  })
}

/** The end of the way down: they are counted at last. However many there were, there was only one. */
export function counted(from: number): Promise<void> {
  const { canvas, ctx, tally, choice } = darken(), on = $<HTMLButtonElement>('#jump')
  $('#stay').hidden = true
  return new Promise((done) => {
    let t = 0, last = performance.now(), over = false
    on.textContent = text('Go on')
    on.onclick = () => { over = true; choice.hidden = true; $('#stay').hidden = false; done() }
    const frame = (now: number) => {
      if (over) return
      const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt
      const W = (canvas.width = Math.ceil(innerWidth / 4)), H = (canvas.height = Math.ceil(innerHeight / 4)), mid = W / 2, floor = H * 0.62
      ctx.fillStyle = '#05040c'; ctx.fillRect(0, 0, W, H)
      // They fold into each other, two by two, on their way to the middle.
      const k = Math.min(1, t / 8), n = k >= 1 ? 1 : Math.max(1, Math.round(from ** ((1 - k) ** 1.6))), shown = Math.min(90, n)
      if (k < 1) for (let i = 1; i < shown; i++) {
        const a = i * 2.39996 + t * 0.35, d = Math.sqrt(i / 90) * W * 0.62 * (1 - k * 0.8), x = mid + Math.cos(a) * d, y = floor - 8 + Math.sin(a) * d * 0.6, img = sheep(11, 3, Math.floor(t * 6 + i) % 2, x > mid ? 'l' : 'r', false)
        ctx.globalAlpha = 0.35 + 0.5 * (1 - Math.sqrt(i / 90)); ctx.drawImage(img, Math.round(x - 5), Math.round(y - 5))
      }
      ctx.globalAlpha = 1
      const img = sheep(34, 3, 0, t > 9.5 ? 'f' : 'l', false)
      ctx.drawImage(img, Math.round(mid - img.width / 2), Math.round(floor - img.height + 6))
      const label = fmt(n)
      if (tally.textContent !== label) tally.textContent = label
      if (t > 11 && choice.hidden) { choice.hidden = false; $('#choice p').textContent = text('It was only ever one, going through every gap.'); on.focus({ preventScroll: true }) }
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })
}

/** The very end: one sheep, one fence, and someone who can finally sleep. */
export function lastNight(): Promise<void> {
  const { canvas, ctx, tally } = darken()
  return new Promise((done) => {
    let t = 0, last = performance.now()
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt
      const W = (canvas.width = Math.ceil(innerWidth / 4)), H = (canvas.height = Math.ceil(innerHeight / 4)), floor = Math.round(H * 0.66), mid = W >> 1, w = 30
      const bed = mid - Math.min(78, (W >> 1) - 26), shown = Math.min(1, t / 2) * Math.max(0, 1 - Math.max(0, t - 14) / 3)
      const box = (x: number, y: number, a: number, b: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), a, b) }
      box(0, 0, W, H, '#05040c')
      ctx.globalAlpha = shown
      box(0, 0, W, floor, '#161c3a'); box(0, floor, W, H - floor, '#232c56')
      for (let i = 0; i < 40; i++) box((i * 97) % W, (i * 53) % Math.max(1, floor - 30), 1, 1, Math.sin(t + i) > 0 ? '#c9cdf0' : '#7f86ba')
      // The bed, out in the field, and whoever was counting.
      box(bed - 24, floor - 14, 3, 18, '#5d4337'); box(bed + 22, floor - 8, 3, 12, '#5d4337'); box(bed - 22, floor - 6, 45, 6, '#c9c6d3')
      box(bed - 20, floor - 10, 11, 5, '#f7f4ea'); box(bed - 17, floor - 14, 8, 7, '#e6b28c'); box(bed - 17, floor - 15, 8, 3, '#5d4337')
      if (t < 11.5) box(bed - 12, floor - 11, 2, 1, '#2a2536'); else box(bed - 13, floor - 10, 3, 1, '#a8584a')
      box(bed - 8, floor - 11 - (Math.sin(t * 1.4) > 0 ? 1 : 0), 31, 8, '#b8433a')
      fence(ctx, mid, floor)
      // It takes its time, jumps, and lies down by the bed.
      const k = Math.max(0, Math.min(1, (t - 2.5) / 7)), from = W + w, to = bed + 38, x = from + (to - from) * k, near = Math.max(0, 1 - ((x - mid) / 30) ** 2), rests = k >= 1
      const img = sheep(w, 3, rests || near > 0 ? 0 : Math.floor(t * 4) % 2, 'l', false)
      ctx.drawImage(img, 0, 0, img.width, rests ? img.height - 5 : img.height, Math.round(x - w / 2), Math.round(floor + 3 - img.height - near * 25 + (rests ? 5 : 0)), img.width, rests ? img.height - 5 : img.height)
      ctx.globalAlpha = 1
      const label = x < mid ? '1' : ''
      if (tally.textContent !== label) tally.textContent = label
      tally.style.opacity = String(shown)
      if (t > 17.5) { tally.style.opacity = ''; done(); return }
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })
}
