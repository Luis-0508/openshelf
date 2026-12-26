# 0001. Electron without runtime dependencies

- Status: Accepted
- Date: 2026-12-26

## Context
The app needs a tray icon, a window, access to the registry and files, and has to draw covers.

## Decision
Electron with plain HTML, CSS and JavaScript, like the other OpenLuis apps. Parsers for Steam's VDF format and for
Battle.net's product database are written here; SQLite comes with Node.js.

## Alternatives considered
- **BoilR or Steam ROM Manager:** maintained and capable, but BoilR needs a SteamGridDB key for artwork, and neither was
  built to run unattended with this set of rules.
- **Tauri:** smaller downloads, but a second language and a different stack from the sibling projects.

## Consequences
Little to audit and update. The download is about 110 MB, and Electron has to be kept current.
