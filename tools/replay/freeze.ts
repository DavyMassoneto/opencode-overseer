import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { isAbsolute, join, relative, resolve } from "node:path"
import { Schema } from "effect"
import { INSTRUCTION_TEXT } from "#overseer/modules/review/internal"
import { buildPrompt, type WorkThresholds } from "#overseer/modules/review/public"
import {
  ERROR_EPISODES_INVALID,
  ERROR_EPISODES_MISSING,
  ERROR_MANIFEST_EXISTS,
  ERROR_PROMPT_EXISTS,
  ERROR_SCRATCH_INSIDE_REPOSITORY,
  ERROR_SEPARATOR,
  EXCLUSIVE_FILE_FLAG,
  MANIFEST_FILE_NAME,
  MANIFEST_SCHEMA_VERSION,
  NEWLINE,
  PARENT_PREFIX,
  PROMPT_DIRECTORY_NAME,
  PROMPT_FILE_SEPARATOR,
  PROMPT_FILE_SUFFIX,
  PROMPT_KIND_BUILT,
  REPOSITORY_ROOT,
  TEXT_ENCODING,
  WINDOWS_FILE_NAME,
  ZERO,
} from "./constants"
import {
  manifestCoverageOf,
  manifestEpisodeOf,
  manifestSampleOf,
  manifestText,
  manifestWindowOf,
  promptRecordOf,
  replayWindows,
  reviewModuleHash,
  sha256Hex,
} from "./manifest"
import { projectChild } from "./project"
import { excludedCount, matchEpisodes, overlapCount, selectSamples } from "./sample"
import { EPISODES_FILE } from "./schemas"
import { closeDatabase, openDatabase, readChildSessions } from "./source"
import {
  type EpisodeInput,
  type EpisodeMatch,
  type FreezeOutcome,
  type FreezeRequest,
  type ProjectedChild,
  type RenderedPrompt,
  type ReplayManifest,
  type ReplayWindow,
  type SampleSelection,
} from "./types"

export function freeze(request: FreezeRequest): FreezeOutcome {
  const manifestPath = join(request.scratchPath, MANIFEST_FILE_NAME)
  if (existsSync(manifestPath)) {
    throw new Error(ERROR_MANIFEST_EXISTS + ERROR_SEPARATOR + manifestPath)
  }
  refuseRepositoryScratch(request.scratchPath)
  const projected = projectDatabase(request.databasePath, request.cutoff)
  const windows = reduceWindows(projected, request.thresholds)
  const episodes = matchEpisodes(readEpisodes(request.episodesPath), windows)
  const selection = selectSamples(windows, episodeWindowsOf(episodes))
  const rendered = renderPrompts(request, sampledWindowsOf(selection))
  writeWindows(request.scratchPath, windows)
  const manifest = manifestOf(request, projected, windows, episodes, selection, rendered)
  writeFileSync(manifestPath, manifestText(manifest), { encoding: TEXT_ENCODING, flag: EXCLUSIVE_FILE_FLAG })
  return { manifestPath, windows: windows.length, prompts: rendered.length }
}

function writeWindows(scratchPath: string, windows: ReadonlyArray<ReplayWindow>): void {
  const lines = windows.map((window) => JSON.stringify({ id: window.id, window: window.window }))
  writeFileSync(join(scratchPath, WINDOWS_FILE_NAME), lines.join(NEWLINE) + NEWLINE, TEXT_ENCODING)
}

function manifestOf(
  request: FreezeRequest,
  projected: ReadonlyArray<ProjectedChild>,
  windows: ReadonlyArray<ReplayWindow>,
  episodes: ReadonlyArray<EpisodeMatch>,
  selection: SampleSelection,
  rendered: ReadonlyArray<RenderedPrompt>,
): ReplayManifest {
  return {
    schemaVersion: MANIFEST_SCHEMA_VERSION,
    cutoff: request.cutoff,
    thresholds: request.thresholds,
    maxPromptBytes: request.maxPromptBytes,
    reviewModuleHash: reviewModuleHash(),
    judgeInstructionHash: sha256Hex(INSTRUCTION_TEXT),
    windows: windows.map(manifestWindowOf),
    sample: manifestSampleOf(
      selection,
      excludedCount(windows, selection),
      overlapCount(selection.development, selection.evaluation),
    ),
    episodes: episodes.map(manifestEpisodeOf),
    coverage: manifestCoverageOf(projected, windows.length),
    prompts: rendered.map(promptRecordOf),
  }
}

function projectDatabase(databasePath: string, cutoff: number): ReadonlyArray<ProjectedChild> {
  const database = openDatabase(databasePath)
  const sessions = readChildSessions(database)
  closeDatabase(database)
  const projected: Array<ProjectedChild> = []
  for (const session of sessions) {
    projected.push(projectChild(session, cutoff))
  }
  return projected
}

function reduceWindows(
  projected: ReadonlyArray<ProjectedChild>,
  thresholds: WorkThresholds,
): ReadonlyArray<ReplayWindow> {
  const windows: Array<ReplayWindow> = []
  for (const child of projected) {
    windows.push(...replayWindows(child, thresholds))
  }
  return windows
}

function readEpisodes(episodesPath: string): ReadonlyArray<EpisodeInput> {
  if (!existsSync(episodesPath)) {
    throw new Error(ERROR_EPISODES_MISSING + ERROR_SEPARATOR + episodesPath)
  }
  return decodeEpisodes(readFileSync(episodesPath, TEXT_ENCODING))
}

function decodeEpisodes(text: string): ReadonlyArray<EpisodeInput> {
  try {
    const decoded = Schema.decodeUnknownSync(EPISODES_FILE)(JSON.parse(text))
    return decoded.episodes.map((episode) => ({
      label: episode.label,
      child: episode.child,
      evidence: episode.evidence,
    }))
  } catch {
    throw new Error(ERROR_EPISODES_INVALID)
  }
}

function episodeWindowsOf(episodes: ReadonlyArray<EpisodeMatch>): ReadonlyArray<ReplayWindow> {
  const windows: Array<ReplayWindow> = []
  for (const match of episodes) {
    const window = match.window
    if (window) {
      windows.push(window)
    }
  }
  return windows
}

function sampledWindowsOf(selection: SampleSelection): ReadonlyArray<ReplayWindow> {
  const windows: Array<ReplayWindow> = [...selection.development, ...selection.evaluation]
  for (const window of selection.episodeWindows) {
    windows.push(window)
  }
  return windows
}

function renderPrompts(request: FreezeRequest, windows: ReadonlyArray<ReplayWindow>): ReadonlyArray<RenderedPrompt> {
  mkdirSync(join(request.scratchPath, PROMPT_DIRECTORY_NAME), { recursive: true })
  const rendered: Array<RenderedPrompt> = []
  for (const window of windows) {
    for (const maxPromptBytes of request.maxPromptBytes) {
      rendered.push(renderPrompt(request.scratchPath, window, maxPromptBytes))
    }
  }
  return rendered
}

function renderPrompt(scratchPath: string, window: ReplayWindow, maxPromptBytes: number): RenderedPrompt {
  const result = buildPrompt({ window: window.window, findings: [], maxPromptBytes })
  if (result.kind !== PROMPT_KIND_BUILT) {
    return { window, maxPromptBytes, file: null, hash: null, result }
  }
  const name = promptFileName(window.id, maxPromptBytes)
  const target = join(scratchPath, PROMPT_DIRECTORY_NAME, name)
  writeExclusive(target, result.prompt)
  return { window, maxPromptBytes, file: join(PROMPT_DIRECTORY_NAME, name), hash: sha256Hex(result.prompt), result }
}

function promptFileName(windowID: string, maxPromptBytes: number): string {
  return windowID + PROMPT_FILE_SEPARATOR + String(maxPromptBytes) + PROMPT_FILE_SUFFIX
}

function writeExclusive(target: string, text: string): void {
  try {
    writeFileSync(target, text, { encoding: TEXT_ENCODING, flag: EXCLUSIVE_FILE_FLAG })
  } catch {
    throw new Error(ERROR_PROMPT_EXISTS + ERROR_SEPARATOR + target)
  }
}

function refuseRepositoryScratch(scratchPath: string): void {
  const resolved = resolve(scratchPath)
  const inside = relative(resolve(REPOSITORY_ROOT), resolved)
  if (inside.length === ZERO || (!inside.startsWith(PARENT_PREFIX) && !isAbsolute(inside))) {
    throw new Error(ERROR_SCRATCH_INSIDE_REPOSITORY + ERROR_SEPARATOR + resolved)
  }
}
