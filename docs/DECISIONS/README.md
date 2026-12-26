# Decision records

Short records of significant technical decisions: what was decided, why, and
what it costs. They are written when a decision is made and are not rewritten
later; a changed decision gets a new record that supersedes the old one.

Name files `NNNN-short-title.md`, numbered in order, and add each record to
the table.

| # | Decision | Status |
|---|---|---|
| [0001](0001-electron-without-runtime-dependencies.md) | Electron without runtime dependencies | Accepted |
| [0002](0002-write-only-while-steam-is-closed.md) | Write only while Steam is closed | Accepted |
| [0003](0003-category-through-the-cloud-storage-file.md) | Category through Steam's cloud storage file | Accepted |

## Template

```markdown
# NNNN. Title

- Status: Proposed | Accepted | Superseded by NNNN
- Date: YYYY-MM-DD

## Context
What problem or force made a decision necessary.

## Decision
What we do.

## Alternatives considered
The real options that were rejected, and why.

## Consequences
What becomes easier, what becomes harder, what to watch.
```
