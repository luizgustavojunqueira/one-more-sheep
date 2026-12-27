// The dark screen between days, where they are counted and where it all ends.
const $ = <T extends HTMLElement>(q: string) => document.querySelector(q) as T

/** Brings the dark up with nothing on it yet. */
export function darken() {
  const root = $('#night'), canvas = $<HTMLCanvasElement>('#night canvas'), tally = $('#tally')
  root.hidden = false
  for (const id of ['#count', '#morning', '#choice', '#asleep', '#fork']) $(id).hidden = true
  tally.textContent = ''
  return { root, canvas, tally, ctx: canvas.getContext('2d')!, choice: $('#choice') }
}
export function fence(ctx: CanvasRenderingContext2D, mid: number, floor: number) {
  ctx.fillStyle = '#8f8aa6'
  for (const x of [-12, 0, 12]) ctx.fillRect(mid + x - 1, floor - 17, 3, 20)
  ctx.fillRect(mid - 17, floor - 13, 35, 2); ctx.fillRect(mid - 17, floor - 6, 35, 2)
}
