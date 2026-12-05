import { type ScratchLayout } from "#fixtures/isolation"
import { type EventStream, type RunningServer } from "#fixtures/opencode"
import { type ClosedWindow, type FindingCode, type SentFinding } from "#overseer/modules/review/public"

import {
  type CommandFailure,
  type CommandLine,
  type ManifestPrompt,
  type ManifestWindow,
  type MaybeString,
  type ReplayManifest,
} from "../types"

export type ReplaySet = "episodes" | "evaluation" | "development"

export interface JudgeModel {
  providerID: string
  id: string
}

export interface RunCommand {
  kind: "run"
  manifestPath: string
  model: JudgeModel
  maxPromptBytes: number
  set: ReplaySet
  concurrency: number
}

export interface ReportCommand {
  kind: "report"
  manifestPath: string
  annotationsPath: MaybeString
  outPath: string
}

export type CommandOutcome = CommandLine | RunCommand | ReportCommand | CommandFailure

export interface WindowResult {
  window: string
  model: string
  maxPromptBytes: number
  outcome: string
  code: MaybeString
  refs: ReadonlyArray<string>
  messageIDs: ReadonlyArray<string>
  reason: MaybeString
  latencyMs: number
  promptBytes: number
  responseBytes: number
}

export interface WindowPayload {
  id: string
  window: ClosedWindow
}

export interface Annotation {
  window: string
  model: string
  maxPromptBytes: number
  label: string
}

export interface AnnotationFile {
  annotations: ReadonlyArray<Annotation>
}

export interface RunRequest {
  manifestPath: string
  model: JudgeModel
  maxPromptBytes: number
  set: ReplaySet
  concurrency: number
}

export interface ResultKey {
  model: string
  maxPromptBytes: number
}

export interface CallBase {
  window: string
  model: string
  maxPromptBytes: number
  latencyMs: number
  promptBytes: number
  responseBytes: number
}

export interface JudgeObservation {
  window: ClosedWindow
  previous: ReadonlyArray<SentFinding>
  text: string
  base: CallBase
}

export interface PromptText {
  window: string
  maxPromptBytes: number
  file: string
  hash: string
  text: string
}

export type MaybeManifestPrompt = ManifestPrompt | null

export type MaybePromptText = PromptText | null

export interface CountRow {
  label: string
  count: number
}

export interface RunSummary {
  calls: number
  skipped: number
  resultsPath: string
  counts: ReadonlyArray<CountRow>
}

export interface RunPlan {
  manifest: ReplayManifest
  scratchPath: string
  windows: ReadonlyArray<ManifestWindow>
  payloads: ReadonlyMap<string, ClosedWindow>
  prompts: ReadonlyMap<string, string>
}

export interface JudgeRuntime {
  server: RunningServer
  stream: EventStream
  layout: ScratchLayout
}

export type MaybeFindingCode = FindingCode | null

export type MaybeSentFinding = SentFinding | null

export type MaybeWindowResult = WindowResult | null

export type MaybeJudgeModel = JudgeModel | null

export type MaybeReplaySet = ReplaySet | null

export type FlagValues = ReadonlyMap<string, ReadonlyArray<string>>

export interface RunContext {
  runtime: JudgeRuntime
  model: JudgeModel
  maxPromptBytes: number
  concurrency: number
  payloads: ReadonlyMap<string, ClosedWindow>
  frozen: ReadonlyMap<string, string>
  findings: Map<string, Array<SentFinding>>
  resultsPath: string
}

export interface EpisodeOutcome {
  label: string
  window: MaybeString
  outcome: MaybeString
  hit: boolean
}

export interface AnnotationCounts {
  deviations: number
  falseAlarms: number
}

export interface Percentiles {
  p50: number
  p95: number
}

export interface PassBarInput {
  episodeHits: number
  episodeTotal: number
  fabricated: number
  validShare: number
  annotated: boolean
  falseAlarms: number
  unlabeledFindings: number
}

export type MaybeAnnotationCounts = AnnotationCounts | null

export type MaybeAnnotations = ReadonlyArray<Annotation> | null

export interface BarRow {
  label: string
  met: boolean
  detail: string
}

export interface GroupScore {
  model: string
  maxPromptBytes: number
  episodes: ReadonlyArray<EpisodeOutcome>
  episodeHits: number
  episodeTotal: number
  uncoveredEpisodes: number
  judged: number
  findings: number
  duplicates: number
  invalid: ReadonlyArray<CountRow>
  fabricated: number
  failures: number
  validShare: number
  p50Ms: number
  p95Ms: number
  promptBytes: number
  responseBytes: number
  annotations: MaybeAnnotationCounts
  unlabeledFindings: number
  bar: ReadonlyArray<BarRow>
  approved: boolean
}

export interface ScoreResult {
  groups: ReadonlyArray<GroupScore>
  unverified: boolean
}

export interface EvaluationInput {
  manifest: ReplayManifest
  results: ReadonlyArray<WindowResult>
  annotations: MaybeAnnotations
}
