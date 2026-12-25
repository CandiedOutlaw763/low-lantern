# Low Lantern

A solo dungeon card game for the browser. Clear 44 cards, four at a time, before your lantern burns out.

**Play it: https://lowlantern.vercel.app/**

![Low Lantern cards](share.png)

It plays by the rules of [Scoundrel](http://www.stfj.net/art/2011/Scoundrel.pdf), the solo card game by Zach Gage and Kurt Bieg. The name, theme, art and sound are original, and this project isn't connected with them.

## What's in it

- 44 original SVG card drawings
- A solver that looks for a winning line before a deck is dealt, so new decks can be beaten
- A daily deck, replays of the same deck, undo, saved runs and stats
- Keyboard and touch controls
- Sound generated in the browser with Web Audio
- No dependencies and no build step

## Run it

Open `play/index.html` in a browser to play. To see the whole site, serve the folder with any static server, such as `python -m http.server`. To run the tests:

```
npm test
```

## Code

| File | What it does |
|---|---|
| `index.html`, `js/home.js` | Lobby, card collection and guide |
| `play/index.html` | The game page |
| `js/rules.js` | Game rules as plain functions over JSON state, with no DOM |
| `js/solver.js` | Beam search that looks for a winning line through a deck |
| `js/art.js` | Card names and drawings |
| `js/game.js` | Interface, input, sound and saving |
