import { type StatementSync } from "node:sqlite"
import {
  type BuiltPrompt,
  type ClosedWindow,
  type PromptResult,
  type ReviewEvent,
  type Tokens,
  type WorkThresholds,
} from "#vigia/modules/review/public"

export type Row = ReturnType<StatementSync["all"]>[number]

export type MaybeString = string | null
export type MaybeTokens = Tokens | null
export type MaybeReviewEvent = ReviewEvent | null
export type MaybeReplayWindow = ReplayWindow | null
export type CoverageCounts = BuiltPrompt["coverage"]
export type CutReason = ClosedWindow["reason"]

export interface ChildSessionRow {
  id: string
  parentID: string
  createdAt: number
}

export interface StoredPart {
  createdAt: number
  type: string
  callID: MaybeString
  text: string
  tool: string
  status: string
  input: string
  output: string
}

export interface StoredMessage {
  id: string
  type: string
  createdAt: number
  text: string
  status: string
  finish: MaybeString
  tokens: MaybeTokens
  error: string
  parts: ReadonlyArray<StoredPart>
}

export interface StoredChild {
  child: ChildSessionRow
  messages: ReadonlyArray<StoredMessage>
}

export interface ProjectionTally {
  messages: number
  projectedMessages: number
  messagesAfterCutoff: number
  syntheticMessages: number
  otherMessages: number
  parts: number
  projectedParts: number
  partsAfterCutoff: number
  excludedParts: number
  unfinishedToolParts: number
  unfinishedSteps: number
}

export interface ProjectedChild {
  childID: string
  parentID: string
  events: ReadonlyArray<ReviewEvent>
  tally: ProjectionTally
}

export interface ReplayWindow {
  id: string
  childID: string
  parentID: string
  objectiveKey: string
  finalStep: string
  events: number
  toolCalls: number
  reason: CutReason
  window: ClosedWindow
}

export interface SampleSelection {
  development: ReadonlyArray<ReplayWindow>
  evaluation: ReadonlyArray<ReplayWindow>
  episodeWindows: ReadonlyArray<ReplayWindow>
  developmentShortfall: number
  evaluationShortfall: number
  evaluationChildren: number
  evaluationParents: number
}

export interface EpisodeInput {
  label: string
  child: string
  evidence: ReadonlyArray<string>
}

export interface EpisodeMatch {
  episode: EpisodeInput
  window: MaybeReplayWindow
  status: string
}

export interface ManifestWindow {
  id: string
  child: string
  objective: string
  finalStep: string
  events: number
  toolCalls: number
  reason: string
}

export interface ManifestSample {
  development: ReadonlyArray<string>
  evaluation: ReadonlyArray<string>
  developmentRequested: number
  evaluationRequested: number
  developmentShortfall: number
  evaluationShortfall: number
  evaluationChildren: number
  evaluationParents: number
  minimumChildren: number
  minimumParents: number
  excludedNotSelected: number
  overlap: number
}

export interface ManifestEpisode {
  label: string
  child: string
  evidence: ReadonlyArray<string>
  window: MaybeString
  status: string
}

export interface ManifestCoverage {
  children: number
  parents: number
  events: number
  windows: number
  tally: ProjectionTally
  unavailable: ReadonlyArray<string>
}

export interface ManifestPrompt {
  window: string
  maxPromptBytes: number
  kind: string
  file: MaybeString
  hash: MaybeString
  coverage: CoverageCounts
}

export interface ReplayManifest {
  schemaVersion: string
  cutoff: number
  thresholds: WorkThresholds
  maxPromptBytes: ReadonlyArray<number>
  reviewModuleHash: string
  judgeInstructionHash: string
  windows: ReadonlyArray<ManifestWindow>
  sample: ManifestSample
  episodes: ReadonlyArray<ManifestEpisode>
  coverage: ManifestCoverage
  prompts: ReadonlyArray<ManifestPrompt>
}

export interface RenderedPrompt {
  window: ReplayWindow
  maxPromptBytes: number
  file: MaybeString
  hash: MaybeString
  result: PromptResult
}

export interface FreezeRequest {
  databasePath: string
  scratchPath: string
  cutoff: number
  episodesPath: string
  maxPromptBytes: ReadonlyArray<number>
  thresholds: WorkThresholds
}

export interface FreezeOutcome {
  manifestPath: string
  windows: number
  prompts: number
}

export interface CommandLine {
  kind: "parsed"
  databasePath: string
  scratchPath: string
  cutoff: number
  episodesPath: string
  maxPromptBytes: ReadonlyArray<number>
  workTokens: number
  toolCalls: number
}

export interface CommandFailure {
  kind: "rejected"
  message: string
}

export type CommandResult = CommandLine | CommandFailure

export interface FlagValues {
  database: MaybeString
  scratch: MaybeString
  cutoff: MaybeString
  episodes: MaybeString
  workTokens: MaybeString
  toolCalls: MaybeString
  maxPromptBytes: ReadonlyArray<string>
}
