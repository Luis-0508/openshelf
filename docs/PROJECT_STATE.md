# Project state

Narrative snapshot of where OpenShelf stands. **The repository is
authoritative:** if git, the code or GitHub issues disagree with this
file, trust them and correct this file.

- Last updated: 2026-12-26
- Verified against: `main` at `75c4ae6`

## What exists

- Finds installed games from ten launchers and adds them to Steam once, with artwork.
- Sorts them into the Steam category "Externe Spiele".
- Launcher overview: link, unlink, open, go to the download page.
- Tray app with autostart, backups and optional Steam restart.
- Online demo with fictional games; installer and portable build from a tag.

See [ARCHITECTURE.md](ARCHITECTURE.md) for how it fits together and
[DECISIONS/](DECISIONS/README.md) for why.

## Active work

- None.

## Blockers

- None.

## Next priorities

1. None planned yet.

## Known limitations

- Real installations were used for EA app, Battle.net and Xbox only. Epic and GOG ran with sample data; Ubisoft,
  Rockstar, Riot, Amazon and itch.io were not tried.
- Starting each game from Steam has not been tested systematically.
- A newer version taking over from a running older one is untested in packaged builds.
- Shortcuts of uninstalled games stay in Steam.
- The builds are not signed.
