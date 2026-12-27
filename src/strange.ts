// Things said now and then once the first round is over. The second is off, the third is theirs, and the last one quiet.
import type { Stage } from './game.ts'
import type { Map } from './undo.ts'

const LINES: Partial<Record<Stage, string[]>>[] = [{}, {
  farm: ['One of them is standing up.', 'Miller is back. He does not blink.', 'They were facing the other way a moment ago.', 'The school is open. Someone is teaching them.'],
  body: ['It is snoring in time with your clicks.', 'The left foot says hello to the right one.', 'Something in here is counting too.', 'It dreamed of you last night.'],
  house: ['The fridge is humming a lullaby.', 'Someone left the light on for you.', 'The slippers do not match the steps.', 'Upstairs, somebody is counting out loud.'],
  country: ['The signposts point at you now.', 'Somebody has sheared the church.', 'The merchant asked your name and wrote it down.', 'All the dogs are indoors.'],
  planet: ['The cities were empty before you got there.', 'There is a bowl of grass on every doorstep.', 'The sea tastes of wool.', 'The maps have teeth marks.'],
  space: ['The moon has gone somewhere to graze.', 'You can hear chewing.', 'One of the stars blinked.', 'Everything out here used to be somebody.'],
  dream: ['This one has your eyes.', 'They are counting too.', 'You have been here before. They remember it.', 'Someone is asleep in there. It might be you.'],
}, {
  farm: ['They shear you on Thursdays.', 'The one with the hat says you are a good flock.', 'Dinner is grass. It has always been grass.', 'The ones on all fours do not talk about it.'],
  cell: ['The black ones all have the same name.', 'One of the halves asked which one it was.', 'They sing it backwards in here.', 'Every pen has a door, and somebody behind it.'],
  slits: ['Each of them remembers both gaps.', 'The ones that never landed are still looking for you.', 'It only blinks when you do.', 'They ask how many of you there are.'],
  country: ['The mayor has hooves and a firm handshake.', 'People are sold by weight.', 'The schools teach how to stand still.', 'A good year. Everyone grew back.'],
  planet: ['They took a vote. It was unanimous.', 'The dogs work for them now.', 'There is a fence around the sea.', 'Nobody remembers who was here first.'],
  space: ['They have named the stars after themselves.', 'The sun has been shorn.', 'They ask what you did with it last time.', 'Nobody looks up any more. Up looks down.'],
  dream: ['They count people to fall asleep.', 'One more person jumps the fence.', 'It is warm inside the wool. There is room.', 'They know the number you stop at.'],
}, {}]
/** What to say, the n-th time something is said in an act. */
export const whisper = (round: number, stage: Stage, n: number): string | null => LINES[round - 1]?.[stage]?.[n] ?? null

/** Said when each map of the last night comes up. */
export const HOMEWARD: Record<Map, string> = {
  cosmos: 'There is nothing left to cover. Time to put them all to sleep.', stars: 'All the other galaxies are asleep.', planets: 'The whole galaxy is snoring.', planet: 'The other planets are asleep. Only this one is left.', country: 'The rest of the world is asleep.',
  pens: 'All of them were the same one. They are tired too.', cell: 'Every pen has stopped singing.', body: 'The heart is slow now. It is only sleep.', house: 'The kitchen is dark. Even the slippers are asleep.', farm: 'This is the farm. It was always here.',
}

/** The color each round is seen in, stronger as an act goes on. */
export const wash = (round: number, k: number) => {
  if (round !== 2 && round !== 3) return null
  const far = (round === 2 ? 0.35 : 0.7) + 0.3 * k
  return `rgb(${[232, 184, 200].map((c) => Math.round(255 + (c - 255) * far)).join()})`
}
