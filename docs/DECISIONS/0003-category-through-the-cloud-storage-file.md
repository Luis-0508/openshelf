# 0003. Category through Steam's cloud storage file

- Status: Accepted
- Date: 2026-12-26

## Context
Steam ignores the `tags` of a shortcut for its categories. They live in `config/cloudstorage` and are synced with the
account. Valve offers no documented way to change them.

## Decision
Add the category to `cloud-storage-namespace-1.json` and list its key in `cloud-storage-namespace-1.modified.json`, which
is where Steam keeps local changes it still has to upload. Checked with a real account: Steam uploaded the change on its
next start and raised the version itself.

## Alternatives considered
- **Raising the version numbers ourselves:** pretends to be a server state.
- **No category:** the games would be spread over the library.

## Consequences
A Steam update can change the format. An unreadable file is left alone, and adding games keeps working without it.
