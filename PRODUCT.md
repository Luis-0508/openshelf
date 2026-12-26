# Product

## Platform
web

## Stack
Electron 45, plain HTML, CSS and JavaScript, no runtime dependencies. Windows only.

## Users
PC players who own games in several launchers and want one library in Steam. (Inferred from the request.)

## Product Purpose
Every game installed through Epic, GOG and other launchers appears in Steam by itself, once, with cover, banner, hero and logo.

## Operating Context
Runs in the tray and is opened rarely: to see what was added, why something was skipped, or to change a setting.

## Capabilities and Constraints
- Steam only accepts new shortcuts while it is closed. OpenShelf waits, or restarts Steam when asked to.
- Only installed games are found. Games owned but not installed are out of scope.
- UI language is German.

## Brand Commitments
A personal project of Luis-0508 with its own name and app icon (`assets/app-icon.svg`).

## Product Principles
1. Never add a game twice; explain every skip.
2. Never damage the user's Steam data: back up, verify, write atomically.
3. Works without accounts or keys.

## Accessibility & Inclusion
Keyboard operable, visible focus, 4.5:1 text contrast, reduced motion respected.
