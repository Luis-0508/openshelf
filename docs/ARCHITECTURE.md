# Architecture

How OpenShelf is put together. The README gives the short version; the reasons are in [`DECISIONS/`](DECISIONS/README.md).

## In one paragraph

A Windows tray app on Electron with plain HTML, CSS and JavaScript. Every five minutes the engine reads which games are
installed, compares them with Steam, fetches artwork and appends what is new to Steam's own files while Steam is closed.
State lives in `%APPDATA%/OpenShelf`: `state.json`, the artwork cache `art/` and `backups/`.

## Layers and boundaries

```mermaid
flowchart TD
  renderer["renderer/: window"] -->|IPC through preload.js| main["main.js: tray, windows, IPC, real system"]
  main --> engine["core/engine.js: order of steps, state"]
  engine --> launchers["core/launchers.js"]
  engine --> plan["core/plan.js"]
  engine --> artwork["core/artwork.js"]
  engine --> steam["core/steam.js, core/collections.js"]
  launchers --> registry["core/registry.js: one PowerShell call"]
  steam --> vdf["core/vdf.js"]
```

`core/` does not import Electron. The engine gets the system (`readSystem`, `isSteamOpen`, `stopSteam` ...) and the
cover painter passed in, which is how the tests run it against a temporary folder.

## Data flow of one run

1. `registry.readSystem()` collects registry keys and Store packages in a single PowerShell call.
2. `launchers.scan()` turns them and the launchers' own files into games. One broken launcher becomes an entry in
   `scanErrors` and never hides the others.
3. `plan()` gives every game a status: `new`, `added`, `steam`, `duplicate`, `removed` or `ignored`, with a reason.
4. `Artwork.fetch()` fills the slots portrait, banner, hero and logo from the first source that has them.
   `painter.js` draws what is missing in a hidden, sandboxed page.
5. `Engine.write()` waits until Steam is closed (or restarts it on request), plans again, then calls
   `steam.addShortcuts()` and `collections.add()`.

## Invariants

- Nothing in Steam's folder is written while `steam.exe` runs: Steam rewrites these files when it exits.
- `shortcuts.vdf` is only changed if parsing and serializing it again gives the same bytes. Unknown fields survive.
- Every change is preceded by a backup and done through a temporary file and a rename.
- A game is added and filed once. `remembered` and `filed` in `state.json` tell "never added" from "removed by the user".
- Images in Steam's `grid` folder are replaced only if they are byte-identical to a cover OpenShelf drew itself.
- `baseTitle()` ignores editions and is for finding artwork only. Duplicates are decided with `normTitle()`.
- The renderer can name a game or launcher by id only. Paths and URLs to open come from the main process.

## Testing

- `test/core.test.js`, `engine.test.js`, `collections.test.js`: logic and file formats, against temporary folders.
- `test/e2e.cjs`: the real app with a fake Steam and this PC's launchers. Not in CI, because it needs both the internet
  and real installations.
- The demo runs the real renderer with `demo/shelf-demo.js` in place of `preload.js`. A new call in `preload.js` needs a
  counterpart there.

## Extending

- **A launcher:** a function in `launchers.js`, its entries in `LAUNCHERS`, `DOWNLOADS`, `SCANNERS` and `clients()`, and a
  test with sample files.
- **A Battle.net game:** a line in the `BLIZZARD` table.
- **A release:** raise the version in `package.json`, add `docs/releases/vX.Y.Z.md`, push the tag `vX.Y.Z`.
