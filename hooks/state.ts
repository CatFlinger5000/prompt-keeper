// What the pane draws from. These last as long as the conversation; the
// library itself is in `$.store`, and `library` here is this session's copy.
//
// The engine lists the values a mod keeps by reading each file by itself, so
// they are declared and used in this one file, and the rest calls what follows.
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type {
  ProjectPrompt,
  PromptDraft,
  PromptFilter,
  PromptLibrary,
  PromptPrefs,
  PromptView,
} from '../types'
import { DEFAULT_PREFS, EMPTY } from './library'

export const PANE = 'prompt-library'
export const TITLE = 'Prompts'

const FIRST_VIEW: PromptView = { at: 'list' }
export const NO_FILTER: PromptFilter = {
  query: '',
  initial: '',
  tag: '',
  page: 0,
  form: 0,
}
export const NO_DRAFT: PromptDraft = { name: '', description: '', tags: '', text: '' }

const library = atom({ plugin: 'prompt-library', key: 'library' } as const, EMPTY, {
  shape: 'library-2',
})
const project = atom({ plugin: 'prompt-library', key: 'project' } as const, [], {
  shape: 'project-1',
})
const prefs = atom({ plugin: 'prompt-library', key: 'prefs' } as const, DEFAULT_PREFS, {
  shape: 'prefs-1',
})
const view = atom({ plugin: 'prompt-library', key: 'view' } as const, FIRST_VIEW, {
  shape: 'view-1',
})
const filter = atom({ plugin: 'prompt-library', key: 'filter' } as const, NO_FILTER, {
  shape: 'filter-1',
})
// What is typed into the open form. No drawing reads these two, so that typing
// never redraws the field being typed in.
const draft = atom({ plugin: 'prompt-library', key: 'draft' } as const, NO_DRAFT, {
  shape: 'draft-1',
})
const answers = atom(
  { plugin: 'prompt-library', key: 'answers' } as const,
  {},
  {
    shape: 'answers-1',
  },
)
const lastSent = atom({ plugin: 'prompt-library', key: 'lastSent' } as const, '')

// A drawing that calls a `get` is drawn again when that value is next set.

export async function getLibrary($: EngineInterface): Promise<PromptLibrary> {
  return read($, library)
}

export async function setLibrary(
  $: EngineInterface,
  change: (now: PromptLibrary) => PromptLibrary,
): Promise<void> {
  await update($, library, change)
}

export async function getProject($: EngineInterface): Promise<ProjectPrompt[]> {
  return read($, project)
}

export async function setProject(
  $: EngineInterface,
  change: (now: ProjectPrompt[]) => ProjectPrompt[],
): Promise<void> {
  await update($, project, change)
}

export async function getPrefs($: EngineInterface): Promise<PromptPrefs> {
  return read($, prefs)
}

export async function setPrefs(
  $: EngineInterface,
  change: (now: PromptPrefs) => PromptPrefs,
): Promise<void> {
  await update($, prefs, change)
}

export async function getView($: EngineInterface): Promise<PromptView> {
  return read($, view)
}

export async function setView(
  $: EngineInterface,
  change: (now: PromptView) => PromptView,
): Promise<void> {
  await update($, view, change)
}

export async function getFilter($: EngineInterface): Promise<PromptFilter> {
  return read($, filter)
}

export async function setFilter(
  $: EngineInterface,
  change: (now: PromptFilter) => PromptFilter,
): Promise<void> {
  await update($, filter, change)
}

export async function getDraft($: EngineInterface): Promise<PromptDraft> {
  return read($, draft)
}

export async function setDraft(
  $: EngineInterface,
  change: (now: PromptDraft) => PromptDraft,
): Promise<void> {
  await update($, draft, change)
}

export async function getAnswers($: EngineInterface): Promise<Record<string, string>> {
  return read($, answers)
}

export async function setAnswers(
  $: EngineInterface,
  change: (now: Record<string, string>) => Record<string, string>,
): Promise<void> {
  await update($, answers, change)
}

export async function getLastSent($: EngineInterface): Promise<string> {
  return read($, lastSent)
}

export async function setLastSent(
  $: EngineInterface,
  change: (now: string) => string,
): Promise<void> {
  await update($, lastSent, change)
}
