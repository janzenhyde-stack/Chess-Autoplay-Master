# How it is built

One app in TypeScript and React, in two shells: [Electron](https://www.electronjs.org) for Windows and [Capacitor](https://capacitorjs.com) for iOS. Both run the same Stockfish, compiled to WebAssembly, in a worker.

| Folder | What is in it |
|---|---|
| `src/core` | Everything that isn't on screen. No React here, except one hook in `store.ts` |
| `src/ui` | Board, pieces, charts and shared controls |
| `src/pages` | One file per page |
| `electron` | The Windows shell |
| `ios` | The Xcode project |
| `tests` | Unit tests, and a test that clicks through the real app |

The parts of `src/core`:

- `uci.ts` talks to the engine: searches wait in line, and stop ends the current one and cancels the rest.
- `strength.ts` turns an ELO into engine limits, and picks moves below 1320.
- `match.ts` runs games. Each start and stop gets a new run number, and work from an old run gives up, so nothing moves after stop.
- `review.ts` grades finished games.
- `chesscom.ts` reads finished games from chess.com's public data.
- `rules.ts` has endings, openings and endgames, on top of chess.js.
- `settings.ts` and `stats.ts` hold saved data and repair damaged files.

Two engines run side by side, one for playing and one for analysis, so they never get in each other's way.
