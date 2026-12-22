/** One earlier text of a prompt, and when it was replaced. */
export type PromptVersion = { text: string; at: number }

/** A prompt in the person's own library. Times are milliseconds since 1970. */
export type SavedPrompt = {
  /** Lower-case letters, digits, `-` and `_`; unique in the library. */
  name: string
  text: string
  description: string
  tags: string[]
  isPinned: boolean
  createdAt: number
  updatedAt: number
  uses: number
  /** 0 when it has never been used. */
  lastUsedAt: number
  /** Earlier texts, newest first. */
  versions: PromptVersion[]
}

export type TrashedPrompt = { prompt: SavedPrompt; deletedAt: number }

/** What the mod keeps between sessions, under the store's `library` key. */
export type PromptLibrary = {
  schema: 1
  prompts: SavedPrompt[]
  trash: TrashedPrompt[]
}

/** A prompt read from the project's `.claude/prompts` folder. Never written. */
export type ProjectPrompt = {
  name: string
  text: string
  description: string
  tags: string[]
  file: string
}

export type PromptSort = 'name' | 'recent' | 'most' | 'newest'

export type PromptPrefs = {
  sort: PromptSort
  /** Which prompts get a `/p-<name>` command of their own. */
  commands: 'all' | 'pinned' | 'off'
  /** Whether pinned prompts show as buttons above the prompt box. */
  hasBar: boolean
  /** Whether `;;name` in a message is swapped for the prompt. */
  hasInline: boolean
}

/** A blank in a prompt: `{{label}}`, `{{label=fallback}}`, `{{label:a|b}}`. */
export type PromptBlank = {
  key: string
  label: string
  hint: string
  options: string[]
  fallback?: string
}

export type PromptDraft = {
  name: string
  description: string
  tags: string
  text: string
}

/** An edit that something else took the place of before it was saved. */
export type ParkedDraft = {
  name: string | null
  was: PromptDraft | null
  draft: PromptDraft
}

export type PromptSource = 'own' | 'project'

/** What the pane shows. `form` numbers each form, so its fields start fresh. */
export type PromptView =
  | { at: 'list' }
  | {
      at: 'edit'
      form: number
      /** The prompt being changed; null for a new one. */
      name: string | null
      /** The prompt as it was saved when the editor opened; null for a new one. */
      was: PromptDraft | null
      initial: PromptDraft
      error: string
      /** Set once the person was told the text looks like it holds a key. */
      isRisky: boolean
      isBusy: boolean
      suggestion: string
    }
  | {
      at: 'fill'
      form: number
      name: string
      source: PromptSource
      how: 'insert' | 'send'
      blanks: PromptBlank[]
      initial: Record<string, string>
      /** Values that filled themselves, and words typed after the command. */
      known: Record<string, string>
      extra: string
      error: string
    }
  | { at: 'history'; name: string; was: PromptDraft | null }
  | { at: 'trash'; isSure: boolean }
  | { at: 'transfer'; form: number; note: string }
  | { at: 'settings' }

export type PromptFilter = {
  query: string
  /** What the search box is drawn with; `query` follows the typing. */
  initial: string
  tag: string
  page: number
  /** Changes when the search box should start empty again. */
  form: number
}

declare module 'claude-code' {
  interface PluginState {
    'prompt-keeper': {
      library: Shaped<PromptLibrary>
      project: Shaped<ProjectPrompt[]>
      prefs: Shaped<PromptPrefs>
      view: Shaped<PromptView>
      filter: Shaped<PromptFilter>
      draft: Shaped<PromptDraft>
      parked: Shaped<ParkedDraft | null>
      answers: Shaped<Record<string, string>>
      lastSent: string
    }
  }
}
