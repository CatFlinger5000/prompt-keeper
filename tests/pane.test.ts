import { describe, expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

import { NOW, ROOT, stage } from './stage'

const SURFACES = ['terminal', 'desktop', 'vscode', 'mobile'] as const
const PANE = {
  plugin: 'prompt-keeper',
  component: 'Pane',
  requestId: 'prompt-keeper',
  props: {
    title: 'Prompts',
    isFocused: true,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

const one = (name: string, text: string, more: object = {}) => ({
  name,
  text,
  description: '',
  tags: [] as string[],
  isPinned: false,
  createdAt: NOW - 1000,
  updatedAt: NOW - 1000,
  usedAt: 0,
  uses: 0,
  versions: [],
  ...more,
})
const LIBRARY = {
  schema: 1,
  prompts: [
    one('clean-up', 'Tidy the code.', { tags: ['style'], uses: 3, usedAt: NOW - 500 }),
    one('explain', 'Explain {{what}} in {{tone=plain}} words, {{size:short|long}}.'),
    one('look', 'What is wrong here?\n{{selection}}', { isPinned: true }),
  ],
  trash: [],
}

type Surface = (typeof SURFACES)[number]
const open = async (
  $: Engine,
  on: On,
  surface: Surface,
  kept: Record<string, unknown> = { library: LIBRARY },
) => {
  const so = stage(on, kept)
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface })
  /** The whole key of a field: its form's number is part of it. */
  const field = async (name: string): Promise<string> => {
    const all = [
      ...(await ui.findAll({ type: 'Input' })),
      ...(await ui.findAll({ type: 'Select' })),
    ]
    const key = all.find(
      each => each.key === name || each.key?.startsWith(`${name}:`),
    )?.key
    if (key === undefined) {
      throw new Error(
        `no field ${name}; there are ${all.map(each => each.key).join(', ')}`,
      )
    }

    return key
  }

  return {
    so,
    ui,
    field,
    type: async (name: string, text: string) =>
      ui.input({ key: await field(name), text, kind: 'change' }),
    enter: async (name: string, text: string) =>
      ui.input({ key: await field(name), text }),
    has: async (text: string | RegExp) => (await ui.find({ text })) !== undefined,
    names: async () =>
      (await ui.findAll({ type: 'Button' }))
        .filter(each => /^(use|shared):/.test(each.key ?? ''))
        .map(each => each.key?.split(':')[1]),
    kept: () => so.kept.get('library')?.value as typeof LIBRARY,
  }
}

for (const surface of SURFACES) {
  describe(surface, () => {
    test('an empty library offers a first prompt and starters', async ($, on) => {
      const { ui, has, names, kept } = await open($, on, surface, {})
      expect(await has('No prompts yet.')).toBe(true)
      await ui.press({ key: 'starters' })
      expect((await names()).length).toBe(6)
      expect(kept().prompts.length).toBe(6)
      await ui.unmount()
    })

    test('the list searches, sorts and uses a prompt', async ($, on) => {
      const { so, ui, type, enter, names, has, field } = await open($, on, surface)
      expect(await names()).toEqual(['look', 'clean-up', 'explain'])
      await ui.select({ key: 'sort', value: 'most' })
      expect(so.kept.get('prefs')?.value).toMatchObject({ sort: 'most' })
      await ui.select({ key: 'tag', value: 'style' })
      expect(await names()).toEqual(['clean-up'])
      await ui.press({ key: 'clear' })
      await type('search', 'tidy')
      expect(await names()).toEqual(['clean-up'])
      await type('search', 'zzz')
      expect(await has('Nothing matches.')).toBe(true)
      await type('search', '#style')
      const before = await field('search')
      await enter('search', '#style')
      expect(so.box.text).toBe('Tidy the code.')
      expect(await field('search')).toBe(before)
      await ui.unmount()
    })

    test('a new prompt is written, checked and saved', async ($, on) => {
      const { so, ui, type, enter, has, names, kept } = await open($, on, surface)
      so.box = { text: 'a draft', cursor: 7 }
      await ui.press({ key: 'new' })
      expect(await has('New prompt')).toBe(true)
      expect((await ui.findAll({ type: 'Input' }))[1]?.props['value']).toBe('a draft')
      await ui.press({ key: 'save' })
      expect(await has(/Give it a name/)).toBe(true)
      await type('name', 'Clean up')
      await ui.press({ key: 'save' })
      expect(await has(/already have a prompt called "clean-up"/)).toBe(true)
      await type('name', 'My Prompt')
      await type('tags', 'One, two')
      await type('description', 'What it does')
      await enter('text', 'Do {{it}}')
      expect(await names()).toEqual(['look', 'clean-up', 'explain', 'my-prompt'])
      expect(kept().prompts.at(-1)).toMatchObject({
        name: 'my-prompt',
        text: 'Do {{it}}',
        tags: ['one', 'two'],
        description: 'What it does',
      })
      expect(so.commands).toContain('p-my-prompt')
      await ui.unmount()
    })

    test('a key in a prompt is warned about, and saved only when said twice', async ($, on) => {
      const { ui, type, has, names } = await open($, on, surface)
      await ui.press({ key: 'new' })
      await type('name', 'login')
      await type('text', 'use sk-abc123')
      await ui.press({ key: 'save' })
      expect(await has(/looks like it holds a key/)).toBe(true)
      await ui.press({ key: 'save-anyway' })
      expect(await names()).toContain('login')
      await ui.unmount()
    })

    test('an edit renames, keeps the old text and brings it back', async ($, on) => {
      const { ui, type, has, names, kept, so } = await open($, on, surface)
      await ui.press({ key: 'edit:clean-up' })
      await type('name', 'tidy')
      await type('text', 'Tidy it well.')
      await ui.press({ key: 'save' })
      expect(await names()).toEqual(['look', 'explain', 'tidy'])
      await ui.press({ key: 'edit:tidy' })
      await ui.press({ key: 'history' })
      expect(await has('Earlier versions of tidy')).toBe(true)
      expect(await has('Tidy the code.')).toBe(true)
      await ui.press({ key: 'back:0' })
      expect(kept().prompts.find(each => each.name === 'tidy')).toMatchObject({
        text: 'Tidy the code.',
        uses: 3,
      })
      await ui.press({ key: 'back' })
      await ui.press({ key: 'pin' })
      await ui.press({ key: 'copy' })
      expect(so.copied).toEqual(['Tidy the code.'])
      await ui.press({ key: 'duplicate' })
      await ui.press({ key: 'save' })
      expect(await names()).toEqual(['look', 'tidy', 'explain', 'tidy-2'])
      await ui.unmount()
    })

    test('a deleted prompt waits in the trash', async ($, on) => {
      const { ui, has, names, kept } = await open($, on, surface)
      expect(await ui.find({ key: 'trash' })).toBeUndefined()
      await ui.press({ key: 'edit:explain' })
      await ui.press({ key: 'delete' })
      expect(await names()).toEqual(['look', 'clean-up'])
      await ui.press({ key: 'trash' })
      expect(await has(/stay for 30 days/)).toBe(true)
      const back = await ui.find({ type: 'Button', text: 'Restore' })
      await ui.press({ key: back?.key ?? '' })
      expect(kept().prompts.length).toBe(3)
      await ui.press({ key: 'back' })
      await ui.press({ key: 'edit:explain' })
      await ui.press({ key: 'delete' })
      await ui.press({ key: 'trash' })
      await ui.press({ key: 'empty' })
      expect(kept().trash.length).toBe(1)
      await ui.press({ key: 'empty-sure' })
      expect(kept().trash.length).toBe(0)
      expect(await has(/^Empty\./)).toBe(true)
      await ui.unmount()
    })

    test('the form asks, keeps to its choices and fills', async ($, on) => {
      const { so, ui, type, enter, has, names } = await open($, on, surface)
      await ui.press({ key: 'use:explain' })
      expect((await ui.find({ type: 'Input', text: '' }))?.props['label']).toBe('what')
      expect(await has(/^Explain \{\{what\}\} in/)).toBe(true)
      await ui.press({ key: 'insert' })
      expect(await has('Still empty: what')).toBe(true)
      const size = (await ui.find({ type: 'Select' }))?.key ?? ''
      await ui.select({ key: size, value: 'long' })
      expect((await ui.find({ type: 'Select' }))?.props['value']).toBe('long')
      await enter('what', 'tides')
      expect(so.box.text).toBe('Explain tides in plain words, long.')
      expect(await names()).toEqual(['look', 'clean-up', 'explain'])
      await ui.press({ key: 'send:explain' })
      await type('what', 'rain')
      await type('tone', 'odd')
      await ui.press({ key: 'send' })
      expect(so.sent).toEqual([{ text: 'Explain rain in odd words, short.' }])
      so.box = { text: '', cursor: 0 }
      await ui.press({ key: 'use:explain' })
      await ui.press({ key: 'as-is' })
      expect(so.box.text).toBe('Explain {{what}} in plain words, short.')
      await ui.unmount()
    })

    test('Claude can suggest a better wording, and the person decides', async ($, on) => {
      const { so, ui, has, field, kept } = await open($, on, surface)
      await ui.press({ key: 'new' })
      await ui.press({ key: 'improve' })
      expect(await has('Write the prompt first.')).toBe(true)
      await ui.press({ key: 'cancel' })
      await ui.press({ key: 'edit:clean-up' })
      await ui.press({ key: 'improve' })
      expect(so.asked[0]).toContain('Tidy the code.')
      expect(await has('A better prompt for {{file}}')).toBe(true)
      await ui.press({ key: 'leave' })
      expect(await has('A better prompt for {{file}}')).toBe(false)
      await ui.press({ key: 'improve' })
      await ui.press({ key: 'take' })
      expect((await ui.find({ key: await field('text') }))?.props['value']).toBe(
        'A better prompt for {{file}}',
      )
      expect(kept().prompts[0]?.text).toBe('Tidy the code.')
      await ui.press({ key: 'save' })
      expect(kept().prompts.find(each => each.name === 'clean-up')?.text).toBe(
        'A better prompt for {{file}}',
      )
      await ui.unmount()
    })

    test('a backup goes out and comes back in', async ($, on) => {
      const { so, ui, enter, has, names } = await open($, on, surface)
      await ui.press({ key: 'transfer' })
      await ui.press({ key: 'copy-backup' })
      await ui.press({ key: 'backup' })
      expect(await has(/^Saved 3 prompts to /)).toBe(true)
      await enter('in', '')
      await enter('in', so.copied[0] ?? '')
      expect(await has('3 prompts you already had.')).toBe(true)
      await enter('in', '/nowhere')
      expect(await has(/ENOENT|Nothing|not/)).toBe(true)
      await ui.press({ key: 'back' })
      expect((await names()).length).toBe(3)
      await ui.unmount()
    })

    test('settings last, and turn commands and buttons on and off', async ($, on) => {
      const { so, ui } = await open($, on, surface)
      await ui.press({ key: 'settings' })
      await ui.press({ key: 'bar' })
      await ui.press({ key: 'inline' })
      await ui.select({ key: 'commands', value: 'off' })
      expect(so.kept.get('prefs')?.value).toMatchObject({
        hasBar: true,
        hasInline: false,
        commands: 'off',
      })
      expect((await ui.find({ key: 'bar' }))?.text).toBe('On')
      const origin = { kind: 'composer' } as const
      await $.prompt.submit({ text: 'use ;;clean-up', origin, wait: true })
      expect(so.sent.at(-1)?.text).toBe('use ;;clean-up')
      await ui.press({ key: 'back' })
      expect(await ui.find({ key: 'sort' })).toBeDefined()
      await ui.unmount()
    })

    test('a project prompt can be used and copied, never sent', async ($, on) => {
      const so = stage(on, { library: LIBRARY })
      so.files.set(
        `${ROOT}/.claude/prompts/ship.md`,
        '---\ndescription: Ship\n---\nShip {{it}}',
      )
      await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true })
      const ui = await $.ui.mount({ ...PANE, surface })
      expect(await ui.find({ text: 'From this project' })).toBeDefined()
      expect(await ui.find({ key: 'send:ship' })).toBeUndefined()
      await ui.press({ key: 'shared:ship' })
      expect(await ui.find({ key: 'send' })).toBeUndefined()
      await ui.press({ key: 'cancel' })
      await ui.press({ key: 'keep:ship' })
      await ui.press({ key: 'save' })
      expect(so.commands).toContain('p-ship')
      await ui.unmount()
    })
  })
}

test('a long list has pages', async ($, on) => {
  const prompts = Array.from({ length: 45 }, (_, at) =>
    one(`p${String(at).padStart(2, '0')}`, 'x'),
  )
  const { ui, names, type, has } = await open($, on, 'desktop', {
    library: { ...LIBRARY, prompts },
  })
  expect((await names()).length).toBe(20)
  await ui.press({ key: 'after' })
  await ui.press({ key: 'after' })
  expect(await names()).toEqual(['p40', 'p41', 'p42', 'p43', 'p44'])
  expect(await ui.find({ key: 'after' })).toBeUndefined()
  await ui.press({ key: 'before' })
  expect(await has('Page 2 of 3')).toBe(true)
  await type('search', 'p4')
  expect((await names())[0]).toBe('p40')
  await ui.unmount()
})

test('the home screen gets a small view', async ($, on) => {
  stage(on, { library: LIBRARY })
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true })
  const props = { ...PANE.props, placement: 'widget' as const }
  const ui = await $.ui.mount({ ...PANE, props, surface: 'desktop' })
  expect(await ui.find({ text: '3 prompts' })).toBeDefined()
  expect(await ui.find({ type: 'Button' })).toBeUndefined()
  await ui.unmount()
})

const BAR = {
  plugin: 'prompt-keeper',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 100,
    scroll: { offset: 0, bodyRows: 10 },
    view: {},
  },
} as const

test('pinned prompts can stand above the prompt box', async ($, on) => {
  on('ui.render', ($, e) => $.ui.resolve(e).Text({ children: ['engine'] }) as never)
  const so = stage(on, { library: LIBRARY, prefs: { hasBar: true } })
  so.selection = 'this text'
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true })
  for (const surface of SURFACES) {
    so.box = { text: '', cursor: 0 }
    const ui = await $.ui.mount({ ...BAR, surface })
    await ui.press({ key: 'bar:look' })
    expect(so.box.text).toBe('What is wrong here?\nthis text')
    expect(await ui.find({ key: 'bar:clean-up' })).toBeUndefined()
    await ui.press({ key: 'bar-more' })
    expect(so.opened.at(-1)).toBe('prompt-keeper')
    await ui.unmount()
  }
})

const MENU = {
  plugin: 'prompt-keeper',
  surface: 'desktop',
  component: 'ContextMenu',
} as const

test('the right-click menu saves a selection and uses prompts on it', async ($, on) => {
  const so = stage(on, { library: LIBRARY })
  await $.session.start({ cwd: ROOT, surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...MENU, props: { selection: { text: 'some words' } } })
  expect((await ui.findAll({ type: 'Button' })).map(each => each.text)).toEqual([
    'Save as prompt',
    'Use look on this',
  ])
  await ui.press({ key: 'with:look' })
  expect(so.box.text).toBe('What is wrong here?\nsome words')
  await ui.press({ key: 'save-prompt' })
  await ui.unmount()
  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await pane.findAll({ type: 'Input' }))[1]?.props['value']).toBe('some words')
  await pane.unmount()
})

test('two sessions that save at once both keep their prompt', async ($, on) => {
  const { so, ui, type, kept } = await open($, on, 'desktop')
  await ui.press({ key: 'new' })
  await type('name', 'mine')
  await type('text', 'From here')
  so.race = () => {
    so.write('library', {
      ...LIBRARY,
      prompts: [...LIBRARY.prompts, one('theirs', 'From there')],
    })
  }
  await ui.press({ key: 'save' })
  expect(
    kept()
      .prompts.map(each => each.name)
      .slice(-2),
  ).toEqual(['theirs', 'mine'])
  await ui.unmount()
})

test('a store that can not be read is set aside, not lost', async ($, on) => {
  const { so, ui, type, kept, has } = await open($, on, 'desktop', {
    library: 'not a library',
  })
  expect(await has('No prompts yet.')).toBe(true)
  await ui.press({ key: 'new' })
  await type('name', 'first')
  await type('text', 'Hello')
  await ui.press({ key: 'save' })
  expect(kept().prompts.map(each => each.name)).toEqual(['first'])
  expect(so.kept.get('library-damaged')?.value).toBe('not a library')
  await ui.unmount()
})

test('a failed save says so and keeps the form', async ($, on) => {
  const { so, ui, type, has } = await open($, on, 'desktop')
  await ui.press({ key: 'new' })
  await type('name', 'mine')
  await type('text', 'From here')
  so.write('library', { schema: 99, prompts: [] })
  await ui.press({ key: 'save' })
  expect(so.toasts.at(-1)).toMatch(/^Not saved: a newer version/)
  expect(await has('New prompt')).toBe(true)
  await ui.unmount()
})
