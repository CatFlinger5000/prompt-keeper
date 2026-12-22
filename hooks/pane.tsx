// The Prompts pane. Each function draws one of its views.
import type { EngineInterface, RenderInput } from 'claude-code'

import type {
  PromptBlank,
  PromptDraft,
  PromptSort,
  PromptView,
  SavedPrompt,
} from '../types'
import { blanksOf, parse } from './blanks'
import {
  attempt,
  bringBack,
  duplicate,
  editSaved,
  improve,
  openCopy,
  openEditor,
  openNew,
  resume,
  saveEditor,
  show,
  takeSuggestion,
  useLastSent,
} from './edit'
import { toBackup } from './files'
import { bringIn, load, savePrefs, syncCommands, takeOut } from './keep'
import {
  TRASH_DAYS,
  ago,
  count,
  emptyTrash,
  pin,
  preview,
  remove,
  restore,
  save,
  search,
  sorted,
  summary,
  tagsOf,
} from './library'
import { STARTERS } from './starters'
import {
  NO_FILTER,
  getDraft,
  getFilter,
  getLastSent,
  getLibrary,
  getParked,
  getPrefs,
  getProject,
  getView,
  setAnswers,
  setDraft,
  setFilter,
  setParked,
  setView,
} from './state'
import type { Given, Target } from './use'
import { finish, focusOn, formNumber, isDoublePress, start, targetNamed } from './use'

type PaneInput = RenderInput<'Pane'>
type ViewAt<At extends PromptView['at']> = Extract<PromptView, { at: At }>

const PAGE = 20
const TRASH_ROWS = 50
/** How much of a prompt its form shows. */
const FORM_LINES = 6

// Presses under way: sending waits until Claude is done with what it is doing.
const pressed = new Set<string>()

/** Uses a prompt from a press, and says in a toast what came of it. */
export async function press(
  $: EngineInterface,
  source: Target['source'],
  name: string,
  given: Given,
): Promise<void> {
  const act = `${given.how}:${source}:${name}`
  if (pressed.has(act)) {
    $.ui.toast(`"${name}" is already on its way.`)

    return
  }
  pressed.add(act)
  try {
    // Another session may have changed it since this one drew it.
    await load($)
    const target = await targetNamed($, source, name)
    const outcome =
      target === undefined
        ? { text: `"${name}" is not in the library any more.` }
        : await start($, target, given)
    $.ui.toast(outcome.text)
  } catch (error) {
    $.ui.toast(
      `That did not work: ${error instanceof Error ? error.message : String(error)}`,
    )
  } finally {
    pressed.delete(act)
  }
}

/** The person's prompts and the project's that fit a search, best first. */
async function matching($: EngineInterface, query: string) {
  const { prompts } = await getLibrary($)
  const shared = await getProject($)
  const { sort } = await getPrefs($)
  const { tag } = await getFilter($)

  return {
    found: search(sorted(prompts, sort), query, tag),
    foundShared: search(
      shared.filter(one => !prompts.some(own => own.name === one.name)),
      query,
      tag,
    ),
  }
}

/** Uses the best match for what stands in the search box. */
async function useFirst($: EngineInterface, typed: string): Promise<void> {
  if (await isDoublePress($)) {
    return
  }
  const { found, foundShared } = await matching($, typed)
  const [first] = found
  const [firstShared] = foundShared
  if (first !== undefined) {
    await press($, 'own', first.name, { how: 'insert', isAsking: true })
  } else if (firstShared !== undefined) {
    await press($, 'project', firstShared.name, { how: 'insert', isAsking: true })
  }
}

export async function drawPane($: EngineInterface, e: PaneInput) {
  const now = await getView($)
  if (e.props.placement === 'widget') {
    return drawGlance($, e)
  }
  switch (now.at) {
    case 'edit':
      return drawEditor($, e, now)
    case 'fill':
      return drawForm($, e, now)
    case 'history':
      return drawHistory($, e, now)
    case 'trash':
      return drawTrash($, e, now)
    case 'transfer':
      return drawTransfer($, e, now)
    case 'settings':
      return drawSettings($, e)
    default:
      return drawList($, e)
  }
}

async function drawGlance($: EngineInterface, e: PaneInput) {
  const { Box, Text } = $.ui.resolve(e)
  const { prompts } = await getLibrary($)

  return (
    <Box flexDirection="column">
      <Text weight="semibold">{count(prompts.length, 'prompt')}</Text>
      {sorted(prompts, 'most')
        .slice(0, 4)
        .map(one => (
          <Text dimColor wrap="truncate-end">
            {one.name}
          </Text>
        ))}
    </Box>
  )
}

async function drawList($: EngineInterface, e: PaneInput) {
  const { Box, Button, Input, Select, Text } = $.ui.resolve(e)
  const { prompts, trash } = await getLibrary($)
  const shared = await getProject($)
  const { sort } = await getPrefs($)
  const { query, initial, tag, page, form } = await getFilter($)
  const held = await getParked($)
  const unsaved = held !== null && (
    <Box columnGap={1} flexWrap="wrap">
      <Button
        key="resume"
        label={`Go on editing ${held.name ?? 'your new prompt'} (not saved)`}
        onPress={() => resume($)}
      />
      <Button
        key="discard"
        label="Discard"
        dimColor
        onPress={() => setParked($, () => null)}
      />
    </Box>
  )

  if (prompts.length === 0 && shared.length === 0) {
    return (
      <Box flexDirection="column" gap={1}>
        {unsaved}
        <Text>No prompts yet.</Text>
        <Text dimColor>
          Save the ones you type again and again, then call them with /p and their name.
        </Text>
        <Box columnGap={1} flexWrap="wrap">
          <Button
            key="new"
            label="New prompt"
            hotkey="n"
            variant="primary"
            onPress={() => openNew($)}
          />
          <Button
            key="starters"
            label="Add starter prompts"
            onPress={() => addStarters($)}
          />
          <Button key="transfer" label="Import" onPress={() => openTransfer($)} />
          {trash.length > 0 && (
            <Button
              key="trash"
              label="Trash"
              dimColor
              onPress={() => show($, { at: 'trash', isSure: false })}
            />
          )}
        </Box>
      </Box>
    )
  }

  const { found, foundShared } = await matching($, query)
  const pages = Math.max(1, Math.ceil(found.length / PAGE))
  const at = Math.min(page, pages - 1)
  const tags = tagsOf([...prompts, ...shared])
  const isFiltered = query !== '' || tag !== ''
  // A terminal has few rows, and its blank lines are whole ones.
  const gap = e.surface === 'terminal' ? 0 : 1

  return (
    <Box flexDirection="column" gap={1}>
      <Box flexDirection="column" gap={gap}>
        <Box columnGap={1} flexWrap="wrap">
          <Button
            key="new"
            label="New prompt"
            hotkey="n"
            variant="primary"
            onPress={() => openNew($)}
          />
          <Button
            key="transfer"
            label="Import and export"
            onPress={() => openTransfer($)}
          />
          <Button
            key="settings"
            label="Settings"
            onPress={() => show($, { at: 'settings' })}
          />
          {trash.length > 0 && (
            <Button
              key="trash"
              label={`Trash (${trash.length})`}
              dimColor
              onPress={() => show($, { at: 'trash', isSure: false })}
            />
          )}
        </Box>
        {unsaved}
        <Input
          key={`search:${form}`}
          label="Search"
          placeholder="name, word or #tag"
          value={initial}
          submitLabel="use the first"
          autoFocus
          onInput={typed => {
            void setFilter($, now => ({ ...now, query: typed, page: 0 }))
          }}
          onSubmit={typed => useFirst($, typed)}
        />
        <Box columnGap={2} flexWrap="wrap">
          {tags.length > 0 && (
            <Select
              key="tag"
              label="Tag"
              value={tag}
              options={[
                { value: '', label: 'any' },
                ...tags.map(one => ({ value: one, label: `#${one}` })),
              ]}
              onSelect={picked => {
                void setFilter($, now => ({ ...now, tag: picked, page: 0 }))
              }}
            />
          )}
          <Select
            key="sort"
            label="Sort"
            value={sort}
            options={[
              { value: 'name', label: 'by name' },
              { value: 'recent', label: 'last used' },
              { value: 'most', label: 'most used' },
              { value: 'newest', label: 'newest' },
            ]}
            onSelect={picked => {
              void savePrefs($, { sort: picked as PromptSort })
            }}
          />
          {isFiltered && (
            <Button
              key="clear"
              label="Clear search"
              dimColor
              onPress={async () => {
                await setFilter($, () => ({ ...NO_FILTER, form: form + 1 }))
                await focusOn($, `search:${form + 1}`)
              }}
            />
          )}
        </Box>
      </Box>
      {found.length + foundShared.length === 0 && <Text dimColor>Nothing matches.</Text>}
      {found.length > 0 && (
        <Box flexDirection="column" gap={gap}>
          {found.slice(at * PAGE, (at + 1) * PAGE).map(one => (
            <Box flexDirection="column">
              <Box gap={1} justifyContent="space-between">
                <Button
                  key={`use:${one.name}`}
                  label={one.isPinned ? `★ ${one.name}` : one.name}
                  onPress={() =>
                    press($, 'own', one.name, { how: 'insert', isAsking: true })
                  }
                />
                <Box gap={1}>
                  <Button
                    key={`send:${one.name}`}
                    label="Send"
                    onPress={() =>
                      press($, 'own', one.name, { how: 'send', isAsking: true })
                    }
                  />
                  <Button
                    key={`edit:${one.name}`}
                    label="Edit"
                    dimColor
                    onPress={() => editSaved($, one.name)}
                  />
                </Box>
              </Box>
              <Text dimColor wrap="truncate-end" maxLines={1}>
                {[summary(one), ...one.tags.map(word => `#${word}`)].join('  ')}
              </Text>
            </Box>
          ))}
        </Box>
      )}
      {pages > 1 && (
        <Box gap={1}>
          {at > 0 && (
            <Button
              key="before"
              label="Previous"
              onPress={() => setFilter($, now => ({ ...now, page: at - 1 }))}
            />
          )}
          <Text dimColor>
            Page {at + 1} of {pages}
          </Text>
          {at < pages - 1 && (
            <Button
              key="after"
              label="Next"
              onPress={() => setFilter($, now => ({ ...now, page: at + 1 }))}
            />
          )}
        </Box>
      )}
      {foundShared.length > 0 && (
        <Box flexDirection="column" gap={gap}>
          <Text weight="semibold">From this project</Text>
          {foundShared.map(one => (
            <Box flexDirection="column">
              <Box gap={1} justifyContent="space-between">
                <Button
                  key={`shared:${one.name}`}
                  label={one.name}
                  onPress={() =>
                    press($, 'project', one.name, { how: 'insert', isAsking: true })
                  }
                />
                <Button
                  key={`keep:${one.name}`}
                  label="Save a copy"
                  dimColor
                  onPress={() => openCopy($, one)}
                />
              </Box>
              <Text dimColor wrap="truncate-end" maxLines={1}>
                {summary(one)}
              </Text>
            </Box>
          ))}
        </Box>
      )}
    </Box>
  )
}

async function addStarters($: EngineInterface): Promise<void> {
  const isAdded = await attempt($, (from, now) =>
    STARTERS.reduce(
      (so, one) =>
        so.prompts.some(own => own.name === one.name) ? so : save(so, one, now),
      from,
    ),
  )
  if (isAdded) {
    await show($, { at: 'list' })
    $.ui.toast(`Added ${count(STARTERS.length, 'prompt')}. Press one to try it.`)
  }
}

async function openTransfer($: EngineInterface): Promise<void> {
  await show($, { at: 'transfer', form: formNumber(), note: '' })
}

async function drawEditor($: EngineInterface, e: PaneInput, form: ViewAt<'edit'>) {
  const { Box, Button, Input, Text } = $.ui.resolve(e)
  const { prompts } = await getLibrary($)
  const last = await getLastSent($)
  const one = prompts.find(own => own.name === form.name)
  const type = (field: keyof PromptDraft) => (typed: string) => {
    void setDraft($, now => ({ ...now, [field]: typed }))
  }
  const submit = (field: keyof PromptDraft) => async (typed: string) => {
    await setDraft($, now => ({ ...now, [field]: typed }))
    await saveEditor($, false)
  }

  return (
    <Box flexDirection="column" gap={1}>
      <Text weight="semibold">
        {form.name === null ? 'New prompt' : `Edit ${form.name}`}
      </Text>
      <Input
        key={`name:${form.form}`}
        label="Name"
        placeholder="short-name"
        value={form.initial.name}
        submitLabel="save"
        {...(form.name === null ? { autoFocus: true as const } : {})}
        onInput={type('name')}
        onSubmit={submit('name')}
      />
      <Input
        key={`text:${form.form}`}
        label="Prompt"
        placeholder="What Claude should do"
        value={form.initial.text}
        rows={10}
        submitLabel="save"
        onInput={type('text')}
        onSubmit={submit('text')}
      />
      <Input
        key={`description:${form.form}`}
        label="Description"
        placeholder="one line, for the list (optional)"
        value={form.initial.description}
        submitLabel="save"
        onInput={type('description')}
        onSubmit={submit('description')}
      />
      <Input
        key={`tags:${form.form}`}
        label="Tags"
        placeholder="review, tests (optional)"
        value={form.initial.tags}
        submitLabel="save"
        onInput={type('tags')}
        onSubmit={submit('tags')}
      />
      {form.error !== '' && <Text color="error">{form.error}</Text>}
      <Box columnGap={1} flexWrap="wrap">
        {form.isRisky ? (
          <Button
            key="save-anyway"
            label="Save anyway"
            onPress={() => saveEditor($, true)}
          />
        ) : (
          <Button
            key="save"
            label="Save"
            variant="primary"
            onPress={() => saveEditor($, false)}
          />
        )}
        <Button key="cancel" label="Cancel" onPress={() => show($, { at: 'list' })} />
        {form.name === null && last !== '' && (
          <Button
            key="last"
            label="Use my last message"
            dimColor
            onPress={() => useLastSent($)}
          />
        )}
        <Button
          key="improve"
          label={form.isBusy ? 'Asking Claude…' : 'Improve with Claude'}
          dimColor
          onPress={() => improve($)}
        />
      </Box>
      {form.suggestion !== '' && (
        <Box flexDirection="column" gap={1} borderStyle="round" paddingX={1}>
          <Text weight="semibold">Claude suggests</Text>
          <Text>{form.suggestion}</Text>
          <Box gap={1}>
            <Button
              key="take"
              label="Use this"
              variant="primary"
              onPress={() => takeSuggestion($)}
            />
            <Button
              key="leave"
              label="Keep mine"
              onPress={() =>
                setView($, now => (now.at === 'edit' ? { ...now, suggestion: '' } : now))
              }
            />
          </Box>
        </Box>
      )}
      {one !== undefined && (
        <Box columnGap={1} flexWrap="wrap">
          <Button
            key="pin"
            label={one.isPinned ? 'Unpin' : 'Pin to the top'}
            dimColor
            onPress={() => attempt($, from => pin(from, one.name, !one.isPinned))}
          />
          <Button
            key="duplicate"
            label="Duplicate"
            dimColor
            onPress={() => duplicate($, one.name)}
          />
          <Button
            key="copy"
            label="Copy"
            dimColor
            onPress={async pressed => {
              const { text } = await getDraft($)
              const { isCopied } = await $.ui.copy({
                text,
                surface: pressed.surface,
              })
              $.ui.toast(
                isCopied ? `Copied "${one.name}".` : 'Could not reach the clipboard.',
              )
            }}
          />
          <Button
            key="history"
            label={`History (${one.versions.length})`}
            dimColor
            onPress={() => show($, { at: 'history', name: one.name, was: form.was })}
          />
          <Button
            key="delete"
            label="Delete"
            dimColor
            onPress={() => throwAway($, one.name)}
          />
        </Box>
      )}
      <Text dimColor>
        {'Blanks: {{file}}, {{tone=friendly}}, {{size:small|large}}. These fill themselves: ' +
          '{{date}}, {{folder}}, {{branch}}, {{selection}}, {{draft}}, {{reply}}.'}
      </Text>
    </Box>
  )
}

export async function throwAway($: EngineInterface, name: string): Promise<boolean> {
  const isGone = await attempt($, (from, now) => remove(from, name, now))
  if (isGone) {
    await show($, { at: 'list' })
    $.ui.toast(`"${name}" is in the trash for ${TRASH_DAYS} days.`)
  }

  return isGone
}

const placeholderOf = (blank: PromptBlank): string => {
  if (blank.fallback === undefined) {
    return blank.hint
  }

  return blank.fallback === '' ? 'optional' : `${blank.fallback} (if left empty)`
}

async function drawForm($: EngineInterface, e: PaneInput, form: ViewAt<'fill'>) {
  const { Box, Button, Input, Select, Text } = $.ui.resolve(e)
  const target = await targetNamed($, form.source, form.name)
  const set = async (key: string, typed: string): Promise<void> => {
    await setAnswers($, now => ({ ...now, [key]: typed }))
  }
  const isLong = (key: string): boolean =>
    ['selection', 'draft', 'reply', 'args'].includes(key)

  return (
    <Box flexDirection="column" gap={1}>
      <Box flexDirection="column">
        <Text weight="semibold">{form.name}</Text>
        <Text dimColor maxLines={FORM_LINES}>
          {target?.prompt.text ?? ''}
        </Text>
      </Box>
      {form.blanks.map((blank, index) =>
        blank.options.length > 0 ? (
          <Select
            key={`${blank.key}:${form.form}`}
            label={blank.label}
            value={form.initial[blank.key] ?? blank.options[0] ?? ''}
            options={blank.options.map(value => ({ value, label: value }))}
            onSelect={async picked => {
              await set(blank.key, picked)
              await setView($, now =>
                now.at === 'fill' && now.form === form.form
                  ? { ...now, initial: { ...now.initial, [blank.key]: picked } }
                  : now,
              )
            }}
          />
        ) : (
          <Input
            key={`${blank.key}:${form.form}`}
            label={blank.label}
            placeholder={placeholderOf(blank)}
            value={form.initial[blank.key] ?? ''}
            rows={isLong(blank.key) ? 5 : 1}
            submitLabel={form.how === 'send' ? 'send' : 'put in the box'}
            {...(index === 0 ? { autoFocus: true as const } : {})}
            onInput={typed => {
              void set(blank.key, typed)
            }}
            onSubmit={async typed => {
              await set(blank.key, typed)
              if (!(await isDoublePress($))) {
                await finish($, form.how, false)
              }
            }}
          />
        ),
      )}
      {form.error !== '' && <Text color="error">{form.error}</Text>}
      <Box columnGap={1} flexWrap="wrap">
        <Button
          key="insert"
          label="Put in the box"
          {...(form.how === 'insert' ? { variant: 'primary' as const } : {})}
          onPress={() => finish($, 'insert', false)}
        />
        {form.source === 'own' && (
          <Button
            key="send"
            label="Send"
            {...(form.how === 'send' ? { variant: 'primary' as const } : {})}
            onPress={() => finish($, 'send', false)}
          />
        )}
        <Button
          key="as-is"
          label="Leave the blanks"
          dimColor
          onPress={() => finish($, 'insert', true)}
        />
        <Button key="cancel" label="Cancel" onPress={() => show($, { at: 'list' })} />
      </Box>
    </Box>
  )
}

async function backToList($: EngineInterface): Promise<void> {
  await show($, { at: 'list' })
}

async function backToEditor(
  $: EngineInterface,
  one: SavedPrompt | undefined,
  was: PromptDraft | null,
): Promise<void> {
  if (one === undefined) {
    await backToList($)
  } else {
    // What was typed before the history was opened is still in the draft.
    await openEditor($, one.name, await getDraft($), was)
  }
}

async function drawHistory($: EngineInterface, e: PaneInput, at: ViewAt<'history'>) {
  const { Box, Button, Text } = $.ui.resolve(e)
  const { prompts } = await getLibrary($)
  const one = prompts.find(own => own.name === at.name)
  const now = await $.clock.now()
  const versions = one?.versions ?? []

  return (
    <Box flexDirection="column" gap={1}>
      <Box gap={1} justifyContent="space-between">
        <Text weight="semibold">Earlier versions of {at.name}</Text>
        <Button key="back" label="Back" onPress={() => backToEditor($, one, at.was)} />
      </Box>
      {versions.length === 0 && (
        <Text dimColor>
          None yet. Each time you change the text, the one before is kept here.
        </Text>
      )}
      {versions.map((old, index) => (
        <Box flexDirection="column">
          <Box gap={1} justifyContent="space-between">
            <Text>Replaced {ago(old.at, now)}</Text>
            <Button
              key={`back:${index}`}
              label="Bring back"
              onPress={() => bringBack($, at.name, old.text)}
            />
          </Box>
          <Text dimColor maxLines={6}>
            {preview(old.text, 600)}
          </Text>
        </Box>
      ))}
    </Box>
  )
}

async function drawTrash($: EngineInterface, e: PaneInput, at: ViewAt<'trash'>) {
  const { Box, Button, Text } = $.ui.resolve(e)
  const { trash } = await getLibrary($)
  const now = await $.clock.now()

  return (
    <Box flexDirection="column" gap={1}>
      <Box gap={1} justifyContent="space-between">
        <Text weight="semibold">Trash</Text>
        <Button key="back" label="Back" onPress={() => backToList($)} />
      </Box>
      <Text dimColor>
        {trash.length === 0
          ? 'Empty. Deleted prompts wait here before they go.'
          : `Deleted prompts stay for ${TRASH_DAYS} days.`}
      </Text>
      {trash.slice(0, TRASH_ROWS).map(one => (
        <Box flexDirection="column">
          <Box gap={1} justifyContent="space-between">
            <Text>
              {one.prompt.name} <Text dimColor>{ago(one.deletedAt, now)}</Text>
            </Text>
            <Button
              key={`restore:${one.prompt.name}:${one.deletedAt}`}
              label="Restore"
              onPress={async () => {
                await attempt($, from => restore(from, one.prompt.name, one.deletedAt))
                await focusOn($, 'back')
              }}
            />
          </Box>
          <Text dimColor wrap="truncate-end" maxLines={1}>
            {summary(one.prompt)}
          </Text>
        </Box>
      ))}
      <Box gap={1}>
        {trash.length > 0 && !at.isSure && (
          <Button
            key="empty"
            label="Empty the trash"
            dimColor
            onPress={() => show($, { at: 'trash', isSure: true })}
          />
        )}
        {trash.length > 0 && at.isSure && (
          <Button
            key="empty-sure"
            label={`Delete ${count(trash.length, 'prompt')} for good`}
            onPress={async () => {
              await attempt($, from => emptyTrash(from, trash))
              await show($, { at: 'trash', isSure: false })
            }}
          />
        )}
      </Box>
    </Box>
  )
}

async function transfer(
  $: EngineInterface,
  run: 'in' | 'out',
  typed: string,
): Promise<void> {
  let note: string
  try {
    note = run === 'in' ? await bringIn($, typed) : await takeOut($, typed)
  } catch (error) {
    note = `That did not work: ${error instanceof Error ? error.message : String(error)}`
  }
  await show($, { at: 'transfer', form: formNumber(), note })
}

async function drawTransfer($: EngineInterface, e: PaneInput, at: ViewAt<'transfer'>) {
  const { Box, Button, Input, Text } = $.ui.resolve(e)

  return (
    <Box flexDirection="column" gap={1}>
      <Box gap={1} justifyContent="space-between">
        <Text weight="semibold">Import</Text>
        <Button key="back" label="Back" onPress={() => backToList($)} />
      </Box>
      <Input
        key={`in:${at.form}`}
        label="From"
        placeholder="a backup, a Markdown file or a folder; or paste a backup"
        value=""
        submitLabel="import"
        onSubmit={typed => {
          if (typed.trim() !== '') {
            void transfer($, 'in', typed)
          }
        }}
      />
      <Box columnGap={1} flexWrap="wrap">
        <Button
          key="commands"
          label="Import my Claude Code commands"
          onPress={() => transfer($, 'in', 'commands')}
        />
      </Box>
      <Text weight="semibold">Export</Text>
      <Input
        key={`out:${at.form}`}
        label="To"
        placeholder="a .json file, or a folder for Markdown files"
        value=""
        submitLabel="export"
        onSubmit={typed => {
          void transfer($, 'out', typed)
        }}
      />
      <Box columnGap={1} flexWrap="wrap">
        <Button
          key="backup"
          label="Save a backup in my home folder"
          onPress={() => transfer($, 'out', '')}
        />
        <Button
          key="copy-backup"
          label="Copy a backup"
          onPress={async pressed => {
            const text = toBackup(await getLibrary($), await $.clock.now())
            const { isCopied } = await $.ui.copy({ text, surface: pressed.surface })
            $.ui.toast(
              isCopied
                ? 'The backup is on the clipboard.'
                : 'Could not reach the clipboard.',
            )
          }}
        />
      </Box>
      {at.note !== '' && <Text>{at.note}</Text>}
      <Text dimColor>
        A folder of Markdown files at .claude/prompts in a project shows up here for
        everyone who works on it.
      </Text>
    </Box>
  )
}

async function drawSettings($: EngineInterface, e: PaneInput) {
  const { Box, Button, Select, Text } = $.ui.resolve(e)
  const now = await getPrefs($)

  return (
    <Box flexDirection="column" gap={1}>
      <Box gap={1} justifyContent="space-between">
        <Text weight="semibold">Settings</Text>
        <Button key="back" label="Back" onPress={() => backToList($)} />
      </Box>
      <Select
        key="commands"
        label="Slash commands like /p-review for"
        value={now.commands}
        options={[
          { value: 'all', label: 'every prompt' },
          { value: 'pinned', label: 'pinned prompts' },
          { value: 'off', label: 'no prompts' },
        ]}
        onSelect={async picked => {
          await savePrefs($, {
            commands: picked === 'pinned' || picked === 'off' ? picked : 'all',
          })
          await syncCommands($)
        }}
      />
      <Box gap={1} justifyContent="space-between">
        <Text>Pinned prompts as buttons above the prompt box</Text>
        <Button
          key="bar"
          label={now.hasBar ? 'On' : 'Off'}
          onPress={() => savePrefs($, { hasBar: !now.hasBar })}
        />
      </Box>
      <Box gap={1} justifyContent="space-between">
        <Text>Swap ;;name in a message for the prompt</Text>
        <Button
          key="inline"
          label={now.hasInline ? 'On' : 'Off'}
          onPress={() => savePrefs($, { hasInline: !now.hasInline })}
        />
      </Box>
      <Text dimColor>
        Your prompts stay on this computer, as plain text in Claude Code's own folder.
      </Text>
    </Box>
  )
}

/** Whether a prompt has a place for selected text, for the right-click menu. */
export const takesSelection = (one: SavedPrompt): boolean =>
  blanksOf(parse(one.text)).some(blank => blank.key === 'selection')
