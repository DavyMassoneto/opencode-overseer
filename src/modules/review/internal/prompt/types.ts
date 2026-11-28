import { type ClosedWindow, type WorkEvent } from "../work"

export type PromptEventKind = WorkEvent["kind"]

export type PromptEvidence = "observed" | "said"

export interface PreviousFinding {
  code: string
  reason: string
}

export interface PromptInput {
  window: ClosedWindow
  instructions?: string
  findings: ReadonlyArray<PreviousFinding>
  maxPromptBytes: number
}

export interface PreparedEvent {
  ref: string
  kind: PromptEventKind
  evidence: PromptEvidence
  messageID: string
  tool: string
  input: string
  status: string
  callID: string
  body: string
}

export interface PromptEventRecord {
  ref: string
  kind: PromptEventKind
  evidence: PromptEvidence
  messageID: string
  tool?: string
  input?: string
  status?: string
  callID?: string
  head?: string
  tail?: string
}

export interface RecordedEvent {
  record: PromptEventRecord
  truncated: boolean
}

export interface BodySplit {
  head: string
  tail: string
  truncated: boolean
}

export interface PromptObjective {
  initial: string
  latest: string
}

export interface PromptCoverage {
  events: number
  included: number
  omitted: number
  shortened: number
}

export interface PromptPayload {
  objective: PromptObjective
  "instructions the child received"?: string
  events: ReadonlyArray<PromptEventRecord>
  coverage: PromptCoverage
  previousFindings: ReadonlyArray<PreviousFinding>
}

export interface PayloadParts {
  objective: PromptObjective
  instructions: string
  previousFindings: ReadonlyArray<PreviousFinding>
}

export interface ReferenceEntry {
  ref: string
  messageID: string
}

export interface BuiltPrompt {
  kind: "built"
  prompt: string
  coverage: PromptCoverage
  references: ReadonlyArray<ReferenceEntry>
}

export interface UnjudgeableWindow {
  kind: "cannot-judge"
  coverage: PromptCoverage
}

export type PromptResult = BuiltPrompt | UnjudgeableWindow
