# One More Sheep

An incremental game about counting sheep. You shear a few by hand, run out of grass, and need more room.

**[Play it in the browser](https://luizgustavojunqueira.github.io/one-more-sheep/)**

![The farm, with sheep grazing in a fenced field](docs/farm.png)

- It has an ending. Getting there takes a few hours.
- Made for a computer. It opens on a phone, but it is a tight fit.
- In English and Portuguese.
- Saves in your browser. You can copy the save from the settings to move it elsewhere.

## Running it

You need a recent version of [Node](https://nodejs.org) (it was made with 26).

```sh
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm run build` | Checks the types and builds into `dist` |
| `npm run sim` | Plays the first round without a screen and prints how long each part takes |
| `npm run stuck` | Plays with random purchases, looking for ways to get stuck |
| `npm run words` | Checks that every text has a translation |
| `npm run deploy` | Publishes the last commit to GitHub Pages |

## How it is made

Made with AI: the code, art, music and text were written by Claude, Anthropic's model, working with me. The idea, the decisions and the playtesting are mine.

TypeScript and a canvas, with no framework or game engine. The sprites are drawn and the music is played by code, so the game has no image or sound files.

In `src`, the rules of each act (`farm.ts`) are kept apart from how it is drawn (`farmView.ts`). That is what lets `sim` play the game without a browser. Text is written in English in the code and translated in `pt.ts`.

## License

[MIT](LICENSE). The font, [Jersey 15](https://fonts.google.com/specimen/Jersey+15), has its own license, the SIL Open Font License.
