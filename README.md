# Prompt Keeper

![Prompt Keeper: save the prompts you repeat, fill in what changes](docs/banner.png)

A [Claude Code mod](https://code.claude.com/docs/en/plugins/mods/overview) for the prompts you type again and again. Save one under a short name and leave blanks in it for the parts that change. Then put it in the prompt box with a slash command, a pane, a right-click or two semicolons.

It works in the terminal, the desktop app and the VS Code extension.

![The Prompts pane: a searchable list of saved prompts, and the form that fills in a prompt's blanks](docs/pane.png)

## Install

You need Claude Code 2.1.339 or later.

**In a Claude Code terminal session:**

```
/plugin install prompt-keeper --marketplace CatFlinger5000/prompt-keeper
```

**From a shell:**

```bash
claude plugin install prompt-keeper --marketplace CatFlinger5000/prompt-keeper
```

**In the desktop app:** click **+** next to the prompt box, then **Plugins** and **Add marketplace**. Enter `CatFlinger5000/prompt-keeper` and add the plugin.

Then type `/prompts`. An empty library offers six starter prompts to try.

### Update or remove it

```bash
claude plugin update prompt-keeper@prompt-keeper
```

Run `/p-export` before you remove it, so you have a backup of your prompts:

```bash
claude plugin uninstall prompt-keeper@prompt-keeper
```

## Use it

Save a prompt:

```
/p-save review #quality Review {{file}} for bugs. List the worst first.
```

Then use it any of these ways:

| You do | What happens |
| --- | --- |
| `/p review src/app.ts` | The prompt goes in the prompt box with the blank filled, ready to change or send |
| `/p-review src/app.ts` | The same; each prompt gets its own command |
| `/p-send review src/app.ts` | It is sent right away |
| `Before we merge: ;;clean-up` | `;;clean-up` is swapped for that prompt as you send the message |
| `/prompts` | The pane opens: search, press a prompt, fill in its blanks |
| Right-click selected text (desktop app) | Save it as a prompt, or use a prompt on it |

Short names work: `/p rev` finds `review` when nothing else starts that way.

### All commands

| Command | What it does |
| --- | --- |
| `/prompts [search]` | Opens the pane |
| `/p [name] [text]` | Puts a prompt in the box. With no name, lists them |
| `/p-send <name> [text]` | Sends a prompt right away |
| `/p-save <name> [#tag] [prompt]` | Saves a prompt. With no prompt, saves the last message you sent |
| `/p-del <name>` | Moves a prompt to the trash |
| `/p-export [file.json or folder]` | Writes a backup, or one Markdown file per prompt |
| `/p-import <path>` | Adds prompts from a backup, a Markdown file or a folder |
| `/p-import commands` | Adds copies of your Claude Code command files |

## Blanks

| Write | You get |
| --- | --- |
| `{{file}}` | A blank to fill in |
| `{{file: path to the file}}` | The same, with a hint |
| `{{tone=friendly}}` | A blank that is "friendly" if you leave it empty |
| `{{size: small \| medium \| large}}` | A choice, starting on the first |
| `{{prompt:style-rules}}` | Another of your saved prompts, put in here |
| `{{cursor}}` | Where the caret goes in the prompt box |
| `$ARGUMENTS` | All the text after the command, as in Claude Code's own command files |
| `\{{` | Two braces, not a blank (`\\{{file}}` is a backslash and then a blank) |

These fill themselves when they can: `{{date}}`, `{{time}}`, `{{folder}}`, `{{path}}`, `{{branch}}`, `{{selection}}` (the text you have selected), `{{draft}}` (what is in the prompt box) and `{{reply}}` (Claude's last answer).

After a command, words fill the blanks in order. Use quotes for a value with spaces, or name the blank: `/p review file="my file.ts"`. Words that no blank takes go under the prompt.

## In the pane

- **Search** by name, text or `#tag`, and sort by name, last used, most used or newest.
- **Pin** prompts to the top. A setting puts the pinned ones above the prompt box as buttons.
- **History** keeps up to 10 earlier versions of a prompt's text, fewer when they are very long. Bring one back with a press.
- **Trash** keeps the last 50 prompts you deleted, for up to 30 days.
- **Unsaved edits** wait at the top of the list if you open something else halfway.
- **Improve with Claude** suggests a clearer wording. Nothing changes until you take it. It makes one request to a Sonnet model on your own account.

## Share prompts with a project

Put Markdown files in `.claude/prompts/` in a repository, and everyone who works on it with this mod sees them under **From this project**:

```markdown
---
description: Get a release ready
tags: [release]
---

Prepare release {{version}}. Update the changelog first.
```

The file's name is the prompt's name. A project's prompts only ever go in the prompt box, never straight to Claude, so you see the text first. `/p-export .claude/prompts` writes your own prompts in this form.

## Your data

- Prompts are kept on your computer, in Claude Code's own plugin data folder. The mod has no server, no analytics and makes no network requests of its own.
- They are **plain text**, so don't save passwords or keys in them. The mod warns you when you save a prompt that looks like it holds one.
- It reads files only from `.claude/prompts` in your project and from what you import: the path you give, or your `.claude/commands` folders. It writes files only when you export, and never over a file that is already there.
- Two sessions can save at the same moment without losing either change. If another session changed the prompt you are editing, you are told before you save over it.

## Good to know

- A prompt that starts with `/` or `!`, or mentions an `@file`, goes in the prompt box even when you ask to send it. Claude Code only runs those when you press Enter yourself.
- Lines like `` !`git status` `` in an imported command file don't run from a saved prompt. The import tells you when it finds one.
- If another plugin already has a command such as `/p-review`, that one keeps it. `/p review` still works.
- The 100 prompts you use most get a command of their own. Settings can limit that to pinned prompts, or turn it off.

## Work on it

```bash
git clone https://github.com/CatFlinger5000/prompt-keeper
cd prompt-keeper
claude --plugin-dir .              # try it
claude plugin test .               # run the tests
claude plugin validate --strict .  # check it
```

| Where | What |
| --- | --- |
| `hooks/register.tsx` | The commands and every place the mod hooks in |
| `hooks/pane.tsx`, `hooks/edit.ts` | The pane, and what its buttons do |
| `hooks/use.ts` | Filling a prompt and putting it in the box |
| `hooks/keep.ts` | Saving, importing and exporting |
| `hooks/blanks.ts`, `hooks/library.ts`, `hooks/files.ts` | The rules, with nothing of Claude Code in them |
| `tests/` | Tests, with a stand-in for Claude Code in `stage.ts` |

Found a problem? [Open an issue](https://github.com/CatFlinger5000/prompt-keeper/issues). For a security problem, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE). This is a community project, not made or endorsed by Anthropic.
