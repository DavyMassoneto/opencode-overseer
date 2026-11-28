import { type FindingCandidate, type ReviewNotice, type SentFinding } from "../verdict"
import { type ClosedWindow, type ReviewEvent, type ReviewWorkState, type WorkThresholds } from "../work"

export interface ReviewModel {
  providerID: string
  modelID: string
}

export interface ReviewConfig {
  thresholds: WorkThresholds
  maxNoticesPerObjective: number
}

export type MaybeParentID = string | null

export type JudgeFailureCategory =
  | "invalid-output"
  | "timeout"
  | "transport-failure"
  | "authentication-failure"
  | "model-not-found"

export type JudgeOutcomeCategory = "success" | JudgeFailureCategory

export interface JudgeTextAnswer {
  kind: "text"
  text: string
}

export interface JudgeFailureAnswer {
  kind: "failure"
  category: JudgeFailureCategory
}

export type JudgeAnswer = JudgeTextAnswer | JudgeFailureAnswer

export type MaybeJudgeAnswer = JudgeAnswer | null

export interface JudgeCallText {
  kind: "text"
  text: string
}

export interface JudgeCallAborted {
  kind: "aborted"
}

export interface JudgeCallFailure {
  kind: "failure"
  category: JudgeFailureCategory
}

export type JudgeCallResult = JudgeCallText | JudgeCallAborted | JudgeCallFailure

export interface JudgeRequest {
  model: ReviewModel
  prompt: string
}

export type JudgePort = (request: JudgeRequest, signal: AbortSignal) => Promise<JudgeAnswer>

export type DeliveryPort = (notice: ReviewNotice) => Promise<void>

export type ParentPort = (childID: string) => Promise<MaybeParentID>

export type InstructionsPort = (childID: string) => string

export type DiagnosticPort = (record: DiagnosticRecord) => void

export interface DiagnosticRecord {
  kind: string
  category: string
  message: string
}

export type MaybeDiagnosticRecord = DiagnosticRecord | null

export interface CircuitState {
  open: boolean
  consecutive: number
}

export interface CircuitTransition {
  state: CircuitState
  diagnostic: MaybeDiagnosticRecord
}

export interface ReviewPorts {
  judge: JudgePort
  delivery: DeliveryPort
  parent: ParentPort
  instructions: InstructionsPort
  diagnostic: DiagnosticPort
}

export interface ReviewRunConfig {
  model: ReviewModel
  maxPromptBytes: number
  thresholds: WorkThresholds
  maxNoticesPerObjective: number
}

export type FindingsByObjective = ReadonlyMap<string, ReadonlyArray<SentFinding>>

export type WaitingWindows = ReadonlyArray<ClosedWindow>

export type MaybeClosedWindow = ClosedWindow | null

export interface ChildReviewState {
  childID: string
  parentID: MaybeParentID
  work: ReviewWorkState
  findings: FindingsByObjective
  inFlight: boolean
  waiting: WaitingWindows
}

export interface ReviewScheduleState {
  config: ReviewConfig
  children: ReadonlyMap<string, ChildReviewState>
  inFlight: number
  circuit: CircuitState
}

export interface WorkInput {
  kind: "work"
  childID: string
  work: ReviewWorkState
}

export interface WindowClosedInput {
  kind: "window-closed"
  childID: string
  parentID: MaybeParentID
  window: ClosedWindow
}

export interface InferenceFailureInput {
  kind: "inference-failure"
  childID: string
  objectiveKey: string
  category: JudgeFailureCategory
}

export interface InferenceSilentInput {
  kind: "inference-silent"
  childID: string
  objectiveKey: string
}

export interface InferenceAbstainedInput {
  kind: "inference-abstained"
  childID: string
  objectiveKey: string
}

export interface InferenceFindingInput {
  kind: "inference-finding"
  childID: string
  objectiveKey: string
  candidate: FindingCandidate
  notice: ReviewNotice
}

export type InferenceOutcomeInput =
  | InferenceFailureInput
  | InferenceSilentInput
  | InferenceAbstainedInput
  | InferenceFindingInput

export interface DeletionInput {
  kind: "deletion"
  sessionID: string
}

export interface StartInferenceAction {
  kind: "start-inference"
  childID: string
  parentID: string
  objectiveKey: string
  window: ClosedWindow
}

export interface DeliverNoticeAction {
  kind: "deliver-notice"
  childID: string
  notice: ReviewNotice
}

export interface AbortInferenceAction {
  kind: "abort-inference"
  childID: string
}

export interface WriteDiagnosticAction {
  kind: "write-diagnostic"
  record: DiagnosticRecord
}

export type ReviewAction = StartInferenceAction | DeliverNoticeAction | AbortInferenceAction | WriteDiagnosticAction

export interface ReviewReduction {
  state: ReviewScheduleState
  actions: ReadonlyArray<ReviewAction>
}

export interface ReviewObservation {
  childID: string
  event: ReviewEvent
}

export type RunnerTask = () => Promise<void>

export interface ReviewSession {
  observe(observation: ReviewObservation): void
  forget(sessionID: string): void
  stop(): void
}

export interface RunnerRuntime {
  ports: ReviewPorts
  config: ReviewRunConfig
  schedule: ReviewScheduleState
  load: AbortController
  calls: Map<string, AbortController>
  queue: Promise<void>
  stopped: boolean
}
