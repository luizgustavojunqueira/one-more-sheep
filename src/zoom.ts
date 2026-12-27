// Going from one act to the next: into the map, or out of it until a bigger one is in sight.
import { hash } from './act.ts'
import { calm, type Spot } from './view.ts'

const $ = (id: string) => document.getElementById(id)!
const canvas = $('field') as HTMLCanvasElement

/** The other way round: into the map, until something smaller fills the view. */
export function zoomIn(old: HTMLCanvasElement) {
  if (calm()) return
  document.getElementById('fade')?.remove()
  old.id = 'fade'
  $('view').insertBefore(old, $('signs'))
  old.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(3)', opacity: 0.9, offset: 0.5 }, { transform: 'scale(7)', opacity: 0 }], { duration: 1500, easing: 'steps(30)' }).onfinish = () => old.remove()
}

/** The map as it looks now. */
export const copy = () => {
  const c = document.createElement('canvas')
  c.width = canvas.width; c.height = canvas.height
  c.getContext('2d')!.drawImage(canvas, 0, 0)
  return c
}

/**
 * The view pulls back from the act just finished until all of the bigger map is in sight. Both pictures
 * shrink at the same speed, and the old one crumbles from its edges inward, so there is no frame around it.
 */
export function zoomOut(old: HTMLCanvasElement, home: () => Spot | null) {
  if (calm()) return
  document.getElementById('fade')?.remove()
  old.id = 'fade'
  const box = $('view'), signs = $('signs'), g = old.getContext('2d')!, { width: W, height: H } = old
  box.insertBefore(old, signs)
  const picture = g.getImageData(0, 0, W, H), STEPS = 28, DEEP = 7, TIME = 1900
  // Which pixels go in which step.
  const when: number[][] = Array.from({ length: STEPS }, () => [])
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const far = Math.min(1, Math.hypot((x - W / 2) / (W / 2), (y - H / 2) / (H / 2)))
    when[Math.min(STEPS - 1, Math.floor(((1 - far) * 0.78 + hash(x, y) * 0.22) * STEPS))].push((y * W + x) * 4 + 3)
  }
  let gone = 0, began = 0
  signs.style.visibility = 'hidden'
  const step = (now: number) => {
    began ||= now
    const k = Math.min(1, (now - began) / TIME), e = k * k * (3 - 2 * k), s = DEEP ** (1 - e), w = (s - 1) / (DEEP - 1)
    const cw = box.clientWidth, ch = box.clientHeight, at = home(), x = at?.x ?? cw / 2, y = at?.y ?? ch / 2
    const px = x + (cw / 2 - x) * w, py = y + (ch / 2 - y) * w
    canvas.style.transformOrigin = `${x}px ${y}px`
    canvas.style.transform = `translate(${px - x}px, ${py - y}px) scale(${s})`
    old.style.transform = `translate(${px - cw / 2}px, ${py - ch / 2}px) scale(${s / DEEP})`
    const upTo = Math.min(STEPS, Math.floor((k / 0.62) ** 0.8 * STEPS))
    if (upTo > gone) {
      for (; gone < upTo; gone++) for (const o of when[gone]) picture.data[o] = 0
      g.putImageData(picture, 0, 0)
    }
    if (k < 1 && old.isConnected) { requestAnimationFrame(step); return }
    if (!old.isConnected) return
    old.remove(); canvas.style.transform = canvas.style.transformOrigin = ''; signs.style.visibility = ''
  }
  // In place before the first frame, or the map would flash by at its full size.
  step(performance.now()); began = 0
}
