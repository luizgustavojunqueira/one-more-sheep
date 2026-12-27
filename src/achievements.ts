// Marks for things worth noticing. They change nothing in the game.
import { on, type Game, type Life } from './game.ts'
import { goal } from './farm.ts'
import { COUNT } from './country.ts'
import { CITIES } from './planet.ts'
import { last } from './undo.ts'
import { heaviest } from './dream.ts'

export interface Mark { id: string; name: string; how: string; art: string; when: (g: Game, life: Life) => boolean }
const farm = (g: Game) => on(g, 'farm')
const country = (g: Game) => on(g, 'country')
const planet = (g: Game) => on(g, 'planet')
const space = (g: Game) => on(g, 'space')
const dream = (g: Game) => on(g, 'dream')

export const MARKS: Mark[] = [
  { id: 'haircut', name: 'Haircut', how: 'Shear a sheep', art: 'shears1', when: (_, l) => l.shorn >= 1 },
  { id: 'dozen', name: "Baker's dozen", how: 'Own 13 sheep', art: 'sheep', when: (g) => (farm(g)?.coats.length ?? 0) >= 13 },
  { id: 'barber', name: 'Barber', how: 'Shear 1,500 sheep yourself', art: 'shears2', when: (_, l) => l.shorn >= 1500 },
  { id: 'strays', name: 'Lost and found', how: 'Bring in 10 lost sheep yourself', art: 'wool', when: (_, l) => l.strays >= 10 },
  { id: 'alone', name: 'No help wanted', how: 'Fill the first day without a shepherd', art: 'shepherd', when: (g) => { const s = farm(g); return !!s && s.day === 1 && s.coats.length >= goal(s) && !s.shepherds } },
  { id: 'aged', name: 'Well aged', how: 'Let 12 cheeses ripen at once', art: 'cheese', when: (g) => (farm(g)?.wheels.filter((w) => w.age >= 120).length ?? 0) >= 12 },
  { id: 'odd', name: 'The odd one', how: 'Shear the black sheep', art: 'black', when: (_, l) => l.black },
  { id: 'night1', name: 'One more', how: 'Sleep through the first night', art: 'bed', when: (g) => g.day >= 2 },
  { id: 'early', name: 'Early night', how: 'Go to bed within 17 minutes on the first day', art: 'crew2', when: (_, l) => l.early },
  { id: 'deals', name: 'Regular customer', how: 'Sell to the merchant 20 times', art: 'road', when: (_, l) => l.deals >= 20 },
  { id: 'nation', name: 'National flock', how: 'Own every county', art: 'mill', when: (g) => { const s = country(g); return !!s && s.owned.filter(Boolean).length === COUNT } },
  { id: 'city', name: 'Quiet neighbourhood', how: 'Empty a city', art: 'city', when: (g) => (planet(g)?.quiet.length ?? 0) >= 1 },
  { id: 'cities', name: 'Nobody home', how: 'Empty every city', art: 'fair', when: (g) => planet(g)?.quiet.length === CITIES.size },
  { id: 'sea', name: 'Dry feet', how: 'Build platforms over the sea', art: 'rafts', when: (g) => !!planet(g)?.upgrades.includes('rafts') },
  { id: 'landing', name: 'Soft landing', how: 'Land on another planet', art: 'three', when: (g) => (space(g)?.body.filter((c) => c > 0).length ?? 0) >= 2 },
  { id: 'outer', name: 'The scenic route', how: 'Reach Neptune before Mars', art: 'nav', when: (g) => { const s = space(g); return !!s && !s.size && s.body[7] > 0 && !s.body[3] } },
  { id: 'sun', name: 'Warm feet', how: 'Land on the sun', art: 'shades', when: (g) => { const s = space(g); return !!s && (s.size > 0 || s.body[8] > 0) } },
  { id: 'sock', name: 'Darning', how: 'Plug the black hole', art: 'plug', when: (g) => !!space(g)?.upgrades.includes('plug') },
  { id: 'dark', name: 'Lights out', how: 'Wrap every galaxy', art: 'loom3', when: (g) => { const s = space(g); return !!s && s.size === 3 && s.star.every((f) => f >= 1) } },
  { id: 'two', name: 'Two by two', how: 'Put two universes together', art: 'twins', when: (g) => !!dream(g) && heaviest(dream(g)!) >= 1 },
  { id: 'heavy', name: 'Heavy sleeper', how: 'Have a sheep of 1,024 universes', art: 'giants', when: (g) => !!dream(g) && heaviest(dream(g)!) >= 10 },
  { id: 'jumped', name: 'Good night', how: 'Jump the last fence', art: 'gate', when: (_, l) => l.jumped },
  { id: 'stayed', name: 'Five more minutes', how: 'Stay at the last fence', art: 'gold', when: (_, l) => l.stayed },
  { id: 'halved', name: 'Half of one', how: 'Cut every sheep in two', art: 'stakehalf', when: (g) => (on(g, 'house')?.halves ?? 0) >= 1 },
  { id: 'cough', name: 'Bless you', how: 'Fill the lungs', art: 'pump', when: (g) => (on(g, 'body')?.full[2] ?? 0) >= 90 },
  { id: 'crowd', name: 'Family tree', how: 'Have 24 pens at once', art: 'three', when: (g) => (on(g, 'cell')?.pens.length ?? 0) >= 24 },
  { id: 'counted', name: 'Just the one', how: 'Count them all at the smallest fence', art: 'gap', when: (_, l) => l.counted },
  { id: 'both', name: 'Over and under', how: 'Reach the end of both paths', art: 'fence', when: (_, l) => l.counted && (l.jumped || l.stayed) },
  { id: 'pact', name: 'Company', how: 'Bring one of them back from the dark', art: 'black', when: (_, l) => l.made.length >= 1 },
  { id: 'owe', name: 'On the slate', how: 'Owe wool', art: 'road', when: (g) => g.s.wool < 0 },
  { id: 'turned', name: 'Role reversal', how: 'Get halfway along the second path', art: 'shepherd', when: (g) => g.round >= 3 },
  { id: 'home', name: 'Back home', how: 'See the farm again on the last night', art: 'hut', when: (g) => (on(g, 'undo')?.layer ?? -1) >= last() },
  { id: 'slept', name: 'Sound asleep', how: 'Fall asleep', art: 'deeper', when: (_, l) => l.slept },
  { id: 'nine', name: 'The whole herd', how: 'Make every pact, over several games', art: 'swarm', when: (_, l) => l.made.length >= 9 },
  { id: 'fork', name: 'The road not taken', how: 'Take both sides of the same choice, on different days', art: 'valley', when: (_, l) => FORKS.some(([a, b]) => l.taken.includes(a) && l.taken.includes(b)) },
]
export const FORKS = [['merino', 'dairy'], ['gold', 'hut'], ['guild', 'coop'], ['double', 'grand'], ['rams', 'tracks'], ['sling', 'nest'], ['lens', 'swarm'], ['long', 'crowd'], ['twins', 'giants'], ['haul', 'sweep'], ['throng', 'focus'], ['both', 'strong'], ['three', 'fat']]
