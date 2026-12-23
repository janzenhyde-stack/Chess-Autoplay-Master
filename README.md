<p align="center"><img src="build/icon.png" width="128" alt=""></p>

<h1 align="center">Chess Autoplay Master</h1>

<p align="center">Pick a strength from 100 to 3200, press <b>Play For Me</b>, and watch it play.<br>For Windows and iPhone, powered by Stockfish 19.</p>

<p align="center">
  <a href="../../releases/latest"><b>Download the latest version</b></a>
</p>

![Dashboard](docs/screenshots/dashboard.png)

## What it does

- **Play For Me** plays game after game on the app's own board until you press stop. The opponent can match your strength, stay fixed, or climb a ladder as you win.
- **Any strength from 100 to 3200 ELO**, by slider, number or preset. Save the setups you like.
- **See it think.** Every move is shown before it is played, with the evaluation and the line behind it. It can also wait for your OK.
- **Play yourself** against Stockfish at any strength.
- **Analysis** of any FEN or PGN, with live lines, move grades, accuracy, opening names and endgame tips.
- **Chess.com games.** Type a username to load finished games from chess.com's public data, review them, and practice from any position.
- **Statistics** for every finished game, with charts.
- Five boards, three original piece sets, three app themes, sounds, and a backup file to move everything between devices.

| Game review | Statistics |
|---|---|
| ![Review](docs/screenshots/review.png) | ![Statistics](docs/screenshots/statistics.png) |

<p align="center"><img src="docs/screenshots/phone-dashboard.png" width="260" alt="Dashboard on a phone"> <img src="docs/screenshots/phone-play.png" width="260" alt="A game on a phone"></p>

## Fair play

This app plays on its own board only. It does not read live games on chess.com or any other site, suggest moves for them, or play in them. Engine help during a game against another person is cheating. Reviewing your games after they end is a great way to learn.

It is not made by or connected to chess.com.

## Install

**Windows 10 or 11 (64-bit):** get the `Setup.exe` from the [latest release](../../releases/latest) and run it. The app isn't signed with a paid certificate, so Windows may show a warning. Choose *More info*, then *Run anyway*.

**iPhone or iPad (iOS 16 or later):** get the `.ipa` from the [latest release](../../releases/latest) and follow [docs/IOS.md](docs/IOS.md). It has to be sideloaded, because it isn't in the App Store.

## How strong is it really?

ELO here is a close guess, not a promise.

- **1320 to 3190** uses Stockfish's own strength limiter.
- **Below 1320** the app looks only one to three half-moves ahead, overlooks things, and sometimes just plays any move. This was tuned with engine matches so that each step scores about what the ELO formula says, and so that 1319 plays level with Stockfish's 1320.
- **Above 3190** nothing is held back. Real strength depends on your device and the thinking time.

The ratings match engine games. A person with the same number on a chess site may find it easier or harder.

## Build it yourself

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install
npm run dev        # in the browser
npm run desktop    # as a desktop app
npm test           # rules, ratings and the real engine
npm run e2e        # clicks through the whole app
npm run windows    # Setup.exe, on Windows
npm run ios:sync   # then open ios/App/App.xcodeproj in Xcode, on a Mac
```

Every release is built by [GitHub Actions](.github/workflows/build.yml). It installs the Windows app and clicks through it, and lets the iPhone app finish games on a simulator, before anything is published.

How the code is organized: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). How releases are made: [docs/RELEASING.md](docs/RELEASING.md).

## License

[GNU GPL v3](LICENSE), because it includes [Stockfish](https://stockfishchess.org) through [stockfish.js](https://github.com/nmrugg/stockfish.js). Rules by [chess.js](https://github.com/jhlywa/chess.js). Opening names from [lichess chess-openings](https://github.com/lichess-org/chess-openings) (CC0). The code was written with AI (Claude).
