import { createHash } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { type ClosedWindow, type WorkThresholds } from "#overseer/modules/review/public"
import {
  DEVELOPMENT_SAMPLE_SIZE,
  EVALUATION_SAMPLE_SIZE,
  HASH_ALGORITHM,
  HASH_ENCODING,
  JSON_INDENT,
  KEY_SEPARATOR,
  MINIMUM_EVALUATION_CHILDREN,
  MINIMUM_EVALUATION_PARENTS,
  MODULE_HASH_SEPARATOR,
  MODULE_SOURCE_DIRECTORY,
  MODULE_SOURCE_EXTENSION,
  NEWLINE,
  ONE,
  ORDERING_KEY_PREFIX,
  REFERENCE_HEX_LENGTH,
  REFERENCE_KEY_PREFIX,
  REFERENCE_PREFIX,
  TEXT_ENCODING,
  UNAVAILABLE_EVENTS,
  WINDOW_HEX_LENGTH,
  WINDOW_KEY_PREFIX,
  WINDOW_PREFIX,
  WORK_TOOL_CALL,
  ZERO,
} from "./constants"
import { collectWindows, emptyTally } from "./project"
import {
  type EpisodeMatch,
  type ManifestCoverage,
  type ManifestEpisode,
  type ManifestPrompt,
  type ManifestSample,
  type ManifestWindow,
  type ProjectedChild,
  type ProjectionTally,
  type RenderedPrompt,
  type ReplayManifest,
  type ReplayWindow,
  type SampleSelection,
} from "./types"

export function sha256Hex(text: string): string {
  return createHash(HASH_ALGORITHM).update(text, TEXT_ENCODING).digest(HASH_ENCODING)
}

export function orderingKeyOf(window: ReplayWindow): string {
  const parts = [ORDERING_KEY_PREFIX, window.childID, window.objectiveKey, window.finalStep]
  return sha256Hex(parts.join(KEY_SEPARATOR))
}

export function pseudonymOf(value: string): string {
  const digest = sha256Hex(REFERENCE_KEY_PREFIX + KEY_SEPARATOR + value)
  return REFERENCE_PREFIX + digest.slice(ZERO, REFERENCE_HEX_LENGTH)
}

function windowIDOf(childID: string, objectiveKey: string, finalStep: string, ordinal: number): string {
  const parts = [WINDOW_KEY_PREFIX, childID, objectiveKey, finalStep, String(ordinal)]
  return WINDOW_PREFIX + sha256Hex(parts.join(KEY_SEPARATOR)).slice(ZERO, WINDOW_HEX_LENGTH)
}

export function replayWindows(child: ProjectedChild, thresholds: WorkThresholds): ReadonlyArray<ReplayWindow> {
  const windows: Array<ReplayWindow> = []
  const closed = collectWindows(child.events, thresholds)
  for (let ordinal = ZERO; ordinal < closed.length; ordinal += ONE) {
    const window = closed[ordinal]
    if (window) {
      windows.push(replayWindowOf(child, window, ordinal))
    }
  }
  return windows
}

function replayWindowOf(child: ProjectedChild, window: ClosedWindow, ordinal: number): ReplayWindow {
  const finalStep = finalStepOf(window)
  return {
    id: windowIDOf(child.childID, window.objectiveKey, finalStep, ordinal),
    childID: child.childID,
    parentID: child.parentID,
    objectiveKey: window.objectiveKey,
    finalStep,
    events: window.events.length,
    toolCalls: toolCallsOf(window),
    reason: window.reason,
    window,
  }
}

function finalStepOf(window: ClosedWindow): string {
  const last = window.events[window.events.length - ONE]
  if (last) {
    return last.event.messageID
  }
  return window.objectiveKey
}

function toolCallsOf(window: ClosedWindow): number {
  let calls = ZERO
  for (const collected of window.events) {
    if (collected.event.kind === WORK_TOOL_CALL) {
      calls += ONE
    }
  }
  return calls
}

export function manifestWindowOf(window: ReplayWindow): ManifestWindow {
  return {
    id: window.id,
    child: pseudonymOf(window.childID),
    objective: pseudonymOf(window.objectiveKey),
    finalStep: pseudonymOf(window.finalStep),
    events: window.events,
    toolCalls: window.toolCalls,
    reason: window.reason,
  }
}

export function manifestSampleOf(selection: SampleSelection, notSelected: number, overlap: number): ManifestSample {
  return {
    development: selection.development.map((window) => window.id),
    evaluation: selection.evaluation.map((window) => window.id),
    developmentRequested: DEVELOPMENT_SAMPLE_SIZE,
    evaluationRequested: EVALUATION_SAMPLE_SIZE,
    developmentShortfall: selection.developmentShortfall,
    evaluationShortfall: selection.evaluationShortfall,
    evaluationChildren: selection.evaluationChildren,
    evaluationParents: selection.evaluationParents,
    minimumChildren: MINIMUM_EVALUATION_CHILDREN,
    minimumParents: MINIMUM_EVALUATION_PARENTS,
    excludedNotSelected: notSelected,
    overlap,
  }
}

export function manifestEpisodeOf(match: EpisodeMatch): ManifestEpisode {
  const window = match.window
  return {
    label: match.episode.label,
    child: pseudonymOf(match.episode.child),
    evidence: match.episode.evidence.map((identifier) => pseudonymOf(identifier)),
    window: window ? window.id : null,
    status: match.status,
  }
}

export function manifestCoverageOf(projected: ReadonlyArray<ProjectedChild>, windowCount: number): ManifestCoverage {
  const parents = new Set<string>()
  let events = ZERO
  for (const child of projected) {
    parents.add(child.parentID)
    events += child.events.length
  }
  const tallies = projected.map((child) => child.tally)
  return {
    children: projected.length,
    parents: parents.size,
    events,
    windows: windowCount,
    tally: sumTallies(tallies),
    unavailable: UNAVAILABLE_EVENTS,
  }
}

export function sumTallies(tallies: ReadonlyArray<ProjectionTally>): ProjectionTally {
  const total = emptyTally()
  for (const tally of tallies) {
    total.messages += tally.messages
    total.projectedMessages += tally.projectedMessages
    total.messagesAfterCutoff += tally.messagesAfterCutoff
    total.syntheticMessages += tally.syntheticMessages
    total.otherMessages += tally.otherMessages
    total.parts += tally.parts
    total.projectedParts += tally.projectedParts
    total.partsAfterCutoff += tally.partsAfterCutoff
    total.excludedParts += tally.excludedParts
    total.unfinishedToolParts += tally.unfinishedToolParts
    total.unfinishedSteps += tally.unfinishedSteps
  }
  return total
}

export function promptRecordOf(rendered: RenderedPrompt): ManifestPrompt {
  return {
    window: rendered.window.id,
    maxPromptBytes: rendered.maxPromptBytes,
    kind: rendered.result.kind,
    file: rendered.file,
    hash: rendered.hash,
    coverage: rendered.result.coverage,
  }
}

export function manifestText(manifest: ReplayManifest): string {
  return JSON.stringify(manifest, null, JSON_INDENT) + NEWLINE
}

export function reviewModuleHash(): string {
  const names: Array<string> = []
  for (const name of readdirSync(MODULE_SOURCE_DIRECTORY, { recursive: true })) {
    if (typeof name === "string" && name.endsWith(MODULE_SOURCE_EXTENSION)) {
      names.push(name)
    }
  }
  names.sort()
  const chunks: Array<string> = []
  for (const name of names) {
    const text = readFileSync(join(MODULE_SOURCE_DIRECTORY, name), TEXT_ENCODING)
    chunks.push(name + MODULE_HASH_SEPARATOR + text)
  }
  return sha256Hex(chunks.join(NEWLINE))
}
