let ctx: AudioContext | null = null
let noise: AudioBuffer
let last = 0
export const sound = { volume: 0.6 }

let cut = 0
/** Two small blades meeting, and the soft drop of the fleece. While cutting without a pause it steps back. */
export function snip() {
  const now = performance.now(), gap = now - cut
  if (gap < 110) return
  cut = now
  const soft = gap < 400 ? 0.55 : 1, high = 0.94 + Math.random() * 0.12
  tick(3100 * high, 0.05 * soft, 0)
  tick(2350 * high, 0.06 * soft, 0.045)
  play(340 + Math.random() * 60, 0.22 * soft)
}
/** A short, clean tap. */
function tick(pitch: number, volume: number, wait: number) {
  if (!ready()) return
  const c = ctx!, at = c.currentTime + wait, o = c.createOscillator(), g = c.createGain()
  o.type = 'triangle'; o.frequency.setValueAtTime(pitch, at); o.frequency.exponentialRampToValueAtTime(pitch * 0.72, at + 0.035)
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(volume * sound.volume, at + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.045)
  o.connect(g).connect(c.destination); o.start(at); o.stop(at + 0.06)
}
/** Hooves on turf. */
export const thud = () => play(220 + Math.random() * 80, 0.7)

/** A heart, heard from inside. */
export const heartbeat = () => { play(70, 0.45); setTimeout(() => play(58, 0.32), 170) }

/** Two universes meeting. The heavier, the deeper. */
export const meet = (level: number, byHand: boolean) => play(620 * 0.92 ** level, byHand ? 0.8 : 0.25)

/** Opens the sound once the player has touched something, which browsers insist on. */
function ready() {
  if (!sound.volume || !navigator.userActivation?.hasBeenActive) return false
  if (!ctx) {
    ctx = new AudioContext()
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.06, ctx.sampleRate)
    const d = noise.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3
  }
  return true
}
// Nothing is heard while the page is out of sight, so the phone may let its speaker rest.
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden) ctx?.suspend(); else ctx?.resume() })
/** A short burst of filtered noise. */
function play(pitch: number, volume: number) {
  if (!ready() || !ctx || ctx.currentTime - last < 0.05) return
  last = ctx.currentTime
  const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), gain = ctx.createGain()
  src.buffer = noise
  band.type = 'bandpass'; band.frequency.value = pitch; band.Q.value = 1.5
  gain.gain.value = volume * sound.volume * 1.6
  src.connect(band).connect(gain).connect(ctx.destination)
  src.start()
}

/** Two soft notes, for an achievement. */
export function chime() {
  play(900, 0.5)
  setTimeout(() => play(1350, 0.5), 110)
}

/** Something bought falls into place: a low knock and the note above it. */
export function place() { tick(392, 0.16, 0); tick(588, 0.13, 0.08) }
