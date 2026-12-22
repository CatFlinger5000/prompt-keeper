# Changelog

## 1.0.0 (2026-12-21)

The first public version, rebuilt from a private 0.1.0. A library saved by 0.1.0 is carried over the first time this version runs, and the old copy is left in place.

### Added

- Blanks: hints, defaults, choices, blanks that fill themselves, prompts inside prompts, and a form that asks for what is missing
- `/p-send`, `/p-export`, `/p-import`, a command for each prompt, and `;;name` inside a message
- In the pane: search, tags, sorting, pinning, descriptions, version history, a trash, settings and starter prompts
- Improve with Claude
- Project prompts from `.claude/prompts`
- Backups, Markdown files and Claude Code command files, in and out
- Right-click menu rows in the desktop app, and pinned prompts as buttons above the prompt box
- A warning when a prompt looks like it holds a key or a password

### Changed

- Saving is safe when several sessions write at once
- A deleted or overwritten prompt can be brought back
