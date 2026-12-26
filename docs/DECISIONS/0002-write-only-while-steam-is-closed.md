# 0002. Write only while Steam is closed

- Status: Accepted
- Date: 2026-12-26

## Context
Steam keeps shortcuts and categories in memory and writes them back when it exits. Changes made meanwhile are lost.

## Decision
OpenShelf waits until Steam is closed. Restarting Steam is a button and an opt-in setting, and is refused while a game
runs.

## Alternatives considered
- **Always restart Steam:** faster, but interrupts downloads and chats without asking.
- **Steam's debugging interface:** works while Steam runs, but means starting Steam with a debug port open.

## Consequences
New games can take until the next time Steam is closed. The app says so instead of failing silently.
