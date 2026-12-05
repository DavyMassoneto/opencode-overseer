import { appendFileSync, existsSync, readFileSync } from "node:fs"
import { Schema } from "effect"
import { decideFinding, findingCandidate, parseVerdict } from "#overseer/modules/review/public"
import {
  ERROR_ANNOTATIONS_INVALID,
  ERROR_ANNOTATIONS_MISSING,
  ERROR_MANIFEST_INVALID,
  ERROR_MANIFEST_MISSING,
  ERROR_SEPARATOR,
  ERROR_WINDOWS_INVALID,
  ERROR_WINDOWS_MISSING,
  NEWLINE,
  ONE,
  TEXT_ENCODING,
  ZERO,
} from "./constants"
import {
  ABORT_ERROR_NAME,
  ANNOTATION_FILE,
  type Annotation,
  AUTHENTICATION_TEXTS,
  type CallBase,
  CLIENT_ERROR_NAME,
  type CountRow,
  DECISION_ADMIT,
  DECISION_CAP_REACHED,
  type JudgeObservation,
  KIND_ACCEPTED,
  MANIFEST,
  MODEL_NOT_FOUND_TEXTS,
  OUTCOME_AUTHENTICATION,
  OUTCOME_CAP_REACHED,
  OUTCOME_DUPLICATE,
  OUTCOME_FINDING,
  OUTCOME_INVALID_PREFIX,
  OUTCOME_MODEL_NOT_FOUND,
  OUTCOME_PROVIDER,
  OUTCOME_TIMEOUT,
  OUTCOME_TRANSPORT,
  OUTCOME_UNKNOWN,
  REPLAY_MAX_NOTICES,
  type ResultKey,
  STATUS_FINDING,
  WINDOW_LINE,
  WINDOW_RESULT,
  type WindowPayload,
  type WindowResult,
} from "./evaluation"
import { type ManifestWindow, type ReplayManifest } from "./types"

export function plainOutcome(base: CallBase, outcome: string): WindowResult {
  return { ...base, outcome, code: null, refs: [], messageIDs: [], reason: null }
}

export function resultOf(observation: JudgeObservation): WindowResult {
  const reading = parseVerdict(observation.text, observation.window)
  if (reading.kind !== KIND_ACCEPTED) {
    return plainOutcome(observation.base, OUTCOME_INVALID_PREFIX + reading.category)
  }
  const verdict = reading.verdict
  if (verdict.status !== STATUS_FINDING) {
    return plainOutcome(observation.base, verdict.status)
  }
  const candidate = findingCandidate(verdict, observation.window)
  const decision = decideFinding(candidate, observation.previous, REPLAY_MAX_NOTICES)
  return {
    ...observation.base,
    outcome: decisionOutcome(decision),
    code: verdict.code,
    refs: verdict.evidence,
    messageIDs: candidate.evidence,
    reason: verdict.reason,
  }
}

function decisionOutcome(decision: string): string {
  if (decision === DECISION_ADMIT) {
    return OUTCOME_FINDING
  }
  if (decision === DECISION_CAP_REACHED) {
    return OUTCOME_CAP_REACHED
  }
  return OUTCOME_DUPLICATE
}

export function failureCategoryOf(error: Error, timedOut: boolean): string {
  if (timedOut || error.name === ABORT_ERROR_NAME) {
    return OUTCOME_TIMEOUT
  }
  const text = error.message.toLowerCase() + error.name.toLowerCase()
  for (const needle of MODEL_NOT_FOUND_TEXTS) {
    if (text.includes(needle)) {
      return OUTCOME_MODEL_NOT_FOUND
    }
  }
  for (const needle of AUTHENTICATION_TEXTS) {
    if (text.includes(needle)) {
      return OUTCOME_AUTHENTICATION
    }
  }
  if (error.name === CLIENT_ERROR_NAME) {
    return OUTCOME_TRANSPORT
  }
  if (text.length > ZERO) {
    return OUTCOME_PROVIDER
  }
  return OUTCOME_UNKNOWN
}

export function resultLine(result: WindowResult): string {
  return JSON.stringify(result)
}

export function appendResult(path: string, result: WindowResult): void {
  appendFileSync(path, resultLine(result) + NEWLINE, TEXT_ENCODING)
}

export function readResults(path: string): ReadonlyArray<WindowResult> {
  if (!existsSync(path)) {
    return []
  }
  const lines = linesOf(readFileSync(path, TEXT_ENCODING))
  return lines.map((line) => Schema.decodeUnknownSync(WINDOW_RESULT)(JSON.parse(line)))
}

export function readWindows(path: string): ReadonlyArray<WindowPayload> {
  if (!existsSync(path)) {
    throw new Error(ERROR_WINDOWS_MISSING + ERROR_SEPARATOR + path)
  }
  try {
    const lines = linesOf(readFileSync(path, TEXT_ENCODING))
    return lines.map((line) => Schema.decodeUnknownSync(WINDOW_LINE)(JSON.parse(line)))
  } catch {
    throw new Error(ERROR_WINDOWS_INVALID + ERROR_SEPARATOR + path)
  }
}

export function readManifest(path: string): ReplayManifest {
  if (!existsSync(path)) {
    throw new Error(ERROR_MANIFEST_MISSING + ERROR_SEPARATOR + path)
  }
  try {
    return Schema.decodeUnknownSync(MANIFEST)(JSON.parse(readFileSync(path, TEXT_ENCODING)))
  } catch {
    throw new Error(ERROR_MANIFEST_INVALID + ERROR_SEPARATOR + path)
  }
}

export function readAnnotations(path: string): ReadonlyArray<Annotation> {
  if (!existsSync(path)) {
    throw new Error(ERROR_ANNOTATIONS_MISSING + ERROR_SEPARATOR + path)
  }
  try {
    return Schema.decodeUnknownSync(ANNOTATION_FILE)(JSON.parse(readFileSync(path, TEXT_ENCODING))).annotations
  } catch {
    throw new Error(ERROR_ANNOTATIONS_INVALID + ERROR_SEPARATOR + path)
  }
}

export function pendingWindows(
  windows: ReadonlyArray<ManifestWindow>,
  results: ReadonlyArray<WindowResult>,
  key: ResultKey,
): ReadonlyArray<ManifestWindow> {
  const done = new Set<string>()
  for (const result of results) {
    if (result.model === key.model && result.maxPromptBytes === key.maxPromptBytes) {
      done.add(result.window)
    }
  }
  return windows.filter((window) => !done.has(window.id))
}

export function countsOf(results: ReadonlyArray<WindowResult>): ReadonlyArray<CountRow> {
  const counts = new Map<string, number>()
  for (const result of results) {
    const current = counts.get(result.outcome)
    if (typeof current === "number") {
      counts.set(result.outcome, current + ONE)
    } else {
      counts.set(result.outcome, ONE)
    }
  }
  const rows: Array<CountRow> = []
  for (const [label, count] of counts) {
    rows.push({ label, count })
  }
  return rows.sort(compareCounts)
}

function compareCounts(left: CountRow, right: CountRow): number {
  if (left.label < right.label) {
    return -1
  }
  if (left.label > right.label) {
    return 1
  }
  return ZERO
}

function linesOf(text: string): ReadonlyArray<string> {
  const lines: Array<string> = []
  for (const line of text.split(NEWLINE)) {
    if (line.trim().length > ZERO) {
      lines.push(line)
    }
  }
  return lines
}
