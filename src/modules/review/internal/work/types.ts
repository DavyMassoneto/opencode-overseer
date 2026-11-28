export type InboxSource = "user" | "synthetic" | "automation"

export interface Tokens {
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
}

export type MaybeBase = number | null

export interface WorkThresholds {
  workTokens: number
  toolCalls: number
}

export interface PendingInbox {
  text: string
  source: InboxSource
}

export interface Objective {
  key: string
  initial: string
  latest: string
}

export type MaybeObjective = Objective | null

export interface AssistantTextEvent {
  kind: "assistant-text"
  messageID: string
  text: string
}

export interface ToolCallEvent {
  kind: "tool-call"
  messageID: string
  callID: string
  tool: string
  input: string
  status: string
  output: string
}

export interface FailedStepEvent {
  kind: "failed-step"
  messageID: string
  stepID: string
  detail: string
}

export interface ForegroundNoticeEvent {
  kind: "foreground-notice"
  messageID: string
  callID: string
  text: string
}

export type WorkEvent = AssistantTextEvent | ToolCallEvent | FailedStepEvent | ForegroundNoticeEvent

export interface CollectedEvent {
  ref: string
  event: WorkEvent
}

export type CutReason = "threshold" | "idle" | "objective"

export type MaybeCutReason = CutReason | null

export interface ClosedWindow {
  objectiveKey: string
  initial: string
  latest: string
  events: ReadonlyArray<CollectedEvent>
  reason: CutReason
}

export interface ReviewWorkState {
  thresholds: WorkThresholds
  inbox: ReadonlyMap<string, PendingInbox>
  objective: MaybeObjective
  base: MaybeBase
  work: number
  calls: number
  seen: ReadonlySet<string>
  counted: ReadonlySet<string>
  events: ReadonlyArray<CollectedEvent>
  windows: ReadonlyArray<ClosedWindow>
}

export interface InboxEnqueuedEvent {
  kind: "inbox-enqueued"
  inboxID: string
  source: InboxSource
  text: string
}

export interface InboxDeliveredEvent {
  kind: "inbox-delivered"
  inboxID: string
  messageID: string
}

export interface InboxCancelledEvent {
  kind: "inbox-cancelled"
  inboxID: string
}

export interface StepEndedEvent {
  kind: "step-ended"
  stepID: string
  messageID: string
  tokens: Tokens
}

export interface StepFailedEvent {
  kind: "step-failed"
  stepID: string
  messageID: string
  detail: string
}

export interface ToolFinishedEvent {
  kind: "tool-finished"
  messageID: string
  callID: string
  tool: string
  input: string
  status: string
  output: string
}

export interface TextFinishedEvent {
  kind: "text-finished"
  messageID: string
  text: string
}

export interface CompactionFinishedEvent {
  kind: "compaction-finished"
}

export interface ForegroundRecordedEvent {
  kind: "foreground-recorded"
  messageID: string
  callID: string
  text: string
}

export interface SessionIdleEvent {
  kind: "idle"
}

export type ReviewEvent =
  | InboxEnqueuedEvent
  | InboxDeliveredEvent
  | InboxCancelledEvent
  | StepEndedEvent
  | StepFailedEvent
  | ToolFinishedEvent
  | TextFinishedEvent
  | CompactionFinishedEvent
  | ForegroundRecordedEvent
  | SessionIdleEvent
