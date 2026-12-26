<div align="center">

<img src="assets/app-icon.svg" alt="" width="88" height="88">

# OpenShelf

**All your games in Steam. Whatever launcher they came from, each of them once.**

[![CI](https://github.com/Luis-0508/openshelf/actions/workflows/ci.yml/badge.svg)](https://github.com/Luis-0508/openshelf/actions/workflows/ci.yml)
[![Electron](https://img.shields.io/badge/Electron-45-47848f?logo=electron&logoColor=white)](https://www.electronjs.org/)
[![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-1a1a1a)](#quick-start)
[![Runtime dependencies](https://img.shields.io/badge/runtime%20dependencies-none-4d6b2f)](package.json)
[![License](https://img.shields.io/badge/license-AGPL--3.0-4d6b2f)](LICENSE)

**[Try it in your browser](https://luis-0508.github.io/openshelf/)** · **[Download for Windows](https://github.com/Luis-0508/openshelf/releases/latest)**

<a href="https://luis-0508.github.io/openshelf/"><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/app-dark.png">
  <img src="docs/images/app-light.png" alt="OpenShelf window: a list of games on the left, the selected game with its Steam artwork on the right" width="900">
</picture></a>

<sub>All games in these pictures are fictional, covers included. The interface is in German.</sub>

</div>

## Overview

You bought it on GOG, claimed it on Epic or got it through the EA app. Then you want to play and have to remember which
launcher it lives in.

OpenShelf sits in the tray and watches for installed games. When a new one appears, it adds it to Steam with cover,
banner, background and logo, and sorts it into a category called *Externe Spiele* (external games). You do nothing.

<div align="center">
<img src="docs/images/how-it-works.svg" alt="Games from Epic, GOG, EA and Xbox move into one row in Steam. A game that exists twice is added once." width="760">
</div>

The orange game exists on Epic and on GOG. It arrives once.

## Features

**No duplicates.** Every game is compared with your Steam games, your existing shortcuts and the other launchers.
"Titanfall™ 2" and "TITANFALL II" are the same game; "Portal" and "Portal 2" are not.

**It says why.** A skipped game stays in the list with its reason, and you can add it anyway.

**Artwork without an account.** Pictures come from the Steam store or the game's own store. Only exact title matches
count. What nobody has, OpenShelf draws itself.

**Your changes win.** Delete a game in Steam, take it out of the category or rename the category: OpenShelf does not undo
it.

**Careful with your files.** It backs up before every change, writes only while Steam is closed and leaves any file alone
that it does not fully understand.

**All launchers at a glance.** See what is linked, unlink what you do not want, open a launcher or get to its official
download page.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/images/launchers.png" alt="Launcher overview with linked and not installed launchers and buttons to unlink, open or download"></td>
    <td width="50%"><img src="docs/images/duplicate.png" alt="A game that was left out because it already comes from Epic Games, with a button to add it anyway"></td>
  </tr>
  <tr>
    <td><b>Launchers.</b> What is linked, what is missing.</td>
    <td><b>Left out, with a reason.</b> This one already comes from Epic.</td>
  </tr>
</table>

## Quick start

1. [Download](https://github.com/Luis-0508/openshelf/releases/latest) the installer, or the portable version if you do
   not want to install anything. Neither is signed, so Windows may warn you: choose *More info*, then *Run anyway*.
2. Start OpenShelf. It shows what it found.
3. Close Steam, or press **Steam jetzt neu starten**. Steam only accepts new games while it is closed.

After that it runs by itself, also after a Windows restart. Both can be turned off in the settings.

### Supported launchers

| Launcher | Status |
|---|---|
| EA app, Battle.net, Xbox | Works with real installations |
| Epic Games, GOG | Tested with sample data only |
| Ubisoft Connect, Rockstar, Riot, Amazon Games, itch.io | Written after the known formats, not yet tried with real games |

If yours is in the lower rows, a [short report](https://github.com/Luis-0508/openshelf/issues/new/choose) of what worked
helps a lot.

## Privacy

There is no account and no telemetry. To find artwork, game titles go to the Steam store and, if you enter a key, to
[SteamGridDB](https://www.steamgriddb.com/). GOG and Microsoft receive the store number of a game. The key is stored
encrypted with Windows' own protection.

## Development

You need Windows and [Node.js](https://nodejs.org/) 24.

```bash
git clone https://github.com/Luis-0508/openshelf.git
cd openshelf
npm ci
npm start
```

`npm start` works with your real Steam. To look first, `npm run scan` prints what would be added and changes nothing.

| Command | What it does |
|---|---|
| `npm test` | Unit tests |
| `npm run test:e2e` | Drives the real app against a fake Steam folder; needs internet for the artwork |
| `npm run demo` | Builds the online demo into `site/` |
| `npm run screenshots` | Renders the pictures above from the demo, with Microsoft Edge |
| `npm run dist` | Installer and portable version in `dist/` |

If `npm run dist` fails with `could not open file ... .nsh`, move the project to a shorter path: the installer tool cannot
read beyond 260 characters.

## Architecture

```text
src/core/launchers.js    finds installed games and launchers
src/core/plan.js         decides what is new, a duplicate or left out
src/core/artwork.js      Steam store, SteamGridDB, the game's own store
src/core/steam.js        reads and writes Steam's shortcut file
src/core/collections.js  the category
src/core/engine.js       runs the steps and waits for Steam
src/renderer/            the window
demo/                    the same window with fictional games
```

Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Why things are the way they are:
[docs/DECISIONS](docs/DECISIONS/README.md). Design: [DESIGN.md](DESIGN.md), [PRODUCT.md](PRODUCT.md).

## Project status

It runs on its author's PC and is young. Known limits:

- Only installed games are found, not everything you own.
- The shortcut of an uninstalled game stays in Steam.
- The category is written to a Steam file that Valve does not document. A Steam update can break that part; the games
  themselves would still be added.

[BoilR](https://github.com/PhilipK/BoilR) and [Steam ROM Manager](https://github.com/SteamGridDB/steam-rom-manager) solve
related problems, also on Linux, and the latter is the better choice for emulators.

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## Security

Please do not report security-sensitive issues publicly. See [SECURITY.md](SECURITY.md).

## License

[AGPL-3.0](LICENSE). The OpenLuis name and logo are not covered by it.

OpenShelf is not affiliated with Valve or any of the launchers. Steam and all other names belong to their owners, and so
does the artwork the app downloads on your PC.

<div align="center">
<br>
<sub>Ein Projekt von OpenLuis</sub>
</div>
