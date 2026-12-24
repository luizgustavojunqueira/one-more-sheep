import { CELLS, COLS, LAND, ROWS } from './planet.ts'

// How a ferry gets from one shore to another: over water wherever there is any, and on foot for the rest.
const wrap = (x: number) => ((x % COLS) + COLS) % COLS
export const sea = (u: number, v: number) => LAND[Math.max(0, Math.min(ROWS - 1, Math.round(v))) * COLS + wrap(Math.round(u))] === '.'
/** Open water, water by the coast, and land. */
const KIND = LAND.map((l, i) => {
  if (l !== '.') return 2
  const x = i % COLS, y = Math.floor(i / COLS)
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!sea(x + dx, y + dy)) return 1
  return 0
})
const COST = [2, 4, 24], LONGEST = 40

export type Route = { at: [number, number][]; long: number[] }

/** The corners of the way there, and how far along each of them is. */
export function route(from: number, to: number): Route {
  const cost = new Int32Array(CELLS).fill(1e9), back = new Int32Array(CELLS).fill(-1), queue: number[][] = Array.from({ length: LONGEST }, () => [])
  cost[from] = 0; queue[0].push(from)
  for (let d = 0, left = 1; left > 0 && cost[to] > d; d++) {
    const now = queue[d % LONGEST]
    for (const c of now) {
      left--
      if (cost[c] !== d) continue
      const x = c % COLS, y = Math.floor(c / COLS)
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if ((!dx && !dy) || y + dy < 0 || y + dy >= ROWS) continue
        const n = (y + dy) * COLS + wrap(x + dx), k = d + (dx && dy ? COST[KIND[n]] * 1.5 : COST[KIND[n]])
        if (k < cost[n]) { cost[n] = k; back[n] = c; queue[k % LONGEST].push(n); left++ }
      }
    }
    now.length = 0
  }
  const cells: number[] = []
  for (let c = to; c >= 0; c = back[c]) cells.push(c)
  cells.reverse()
  // East and west run on past the edge of the map, so that the way is one line.
  const way: [number, number][] = []
  let u = from % COLS
  cells.forEach((c, i) => {
    if (i) { const dx = (c % COLS) - (cells[i - 1] % COLS); u += Math.abs(dx) > 1 ? -Math.sign(dx) : dx }
    way.push([u, Math.floor(c / COLS)])
  })
  // Straight lines instead of steps, as long as they touch nothing worse than the steps did.
  const at = [way[0]]
  for (let i = 0; i < way.length - 1;) {
    let next = i + 1, worst = Math.max(KIND[cells[i]], KIND[cells[i + 1]])
    for (let j = i + 2; j < way.length; j++) {
      worst = Math.max(worst, KIND[cells[j]])
      // Land and water are never joined in one line.
      if (worst === 2 && cells.slice(i + 1, j + 1).some((c) => KIND[c] < 2)) break
      if (clear(way[i], way[j], worst)) next = j
    }
    at.push(way[next]); i = next
  }
  const long = [0]
  for (let i = 1; i < at.length; i++) long.push(long[i - 1] + Math.hypot(at[i][0] - at[i - 1][0], at[i][1] - at[i - 1][1]))
  return { at, long }
}
function clear([ax, ay]: [number, number], [bx, by]: [number, number], worst: number) {
  const n = Math.ceil(Math.hypot(bx - ax, by - ay) * 3)
  for (let k = 1; k < n; k++) if (KIND[Math.round(ay + ((by - ay) * k) / n) * COLS + wrap(Math.round(ax + ((bx - ax) * k) / n))] > worst) return false
  return true
}

/** Where someone is who has come `k` of the way, and which way they face. */
export function along({ at, long }: Route, k: number) {
  const d = Math.min(1, Math.max(0, k)) * long[long.length - 1]
  let i = 1
  while (i < at.length - 1 && long[i] < d) i++
  const [ax, ay] = at[i - 1], [bx, by] = at[i] ?? at[0], f = (d - long[i - 1]) / ((long[i] ?? 1) - long[i - 1] || 1), u = ax + (bx - ax) * f, v = ay + (by - ay) * f
  return { u: wrap(u), v, du: bx - ax, dv: by - ay, wet: sea(u, v) }
}
