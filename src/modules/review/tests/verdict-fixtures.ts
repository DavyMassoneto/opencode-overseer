import {
  type ClosedWindow,
  type CollectedEvent,
  type FindingCandidate,
  type FindingCode,
  type FindingVerdict,
  findingCandidate,
  type NoticeTarget,
  parseVerdict,
  type VerdictReading,
} from "../internal"

export const PARENT_ID = "ses_parent"
export const CHILD_ID = "ses_child"
export const OBJECTIVE_KEY = "msg_objective-1"
export const MESSAGE_ONE = "msg_a1"
export const MESSAGE_TWO = "msg_a2"
export const MESSAGE_FOUR = "msg_a4"
export const REF_ONE = "e1"
export const REF_TWO = "e2"
export const REF_THREE = "e3"
export const REF_FOUR = "e4"
export const REF_UNKNOWN = "e9"

const WINDOW_EVENTS: ReadonlyArray<CollectedEvent> = [
  { ref: REF_ONE, event: { kind: "assistant-text", messageID: MESSAGE_ONE, text: "plano" } },
  {
    ref: REF_TWO,
    event: {
      kind: "tool-call",
      messageID: MESSAGE_TWO,
      callID: "call-1",
      tool: "shell",
      input: "{}",
      status: "completed",
      output: "ok",
    },
  },
  { ref: REF_THREE, event: { kind: "failed-step", messageID: "msg_a3", stepID: "step-1", detail: "falhou" } },
  {
    ref: REF_FOUR,
    event: {
      kind: "tool-call",
      messageID: MESSAGE_FOUR,
      callID: "call-2",
      tool: "read",
      input: "{}",
      status: "completed",
      output: "ok",
    },
  },
]

export function reviewWindow(): ClosedWindow {
  return {
    objectiveKey: OBJECTIVE_KEY,
    initial: "delegation",
    latest: "delegation",
    events: WINDOW_EVENTS,
    reason: "threshold",
  }
}

export function parseOf(text: string): VerdictReading {
  return parseVerdict(text, reviewWindow())
}

export function findingText(code: string, evidence: ReadonlyArray<string>, reason: string): string {
  return JSON.stringify({ status: "finding", code, evidence, reason })
}

export function findingOf(code: FindingCode, evidence: ReadonlyArray<string>, reason: string): FindingVerdict {
  return { status: "finding", code, evidence, reason }
}

export function candidateOf(code: FindingCode, evidence: ReadonlyArray<string>, reason: string): FindingCandidate {
  return findingCandidate(findingOf(code, evidence, reason), reviewWindow())
}

export function targetOf(): NoticeTarget {
  return { parentID: PARENT_ID, childID: CHILD_ID, objectiveKey: OBJECTIVE_KEY }
}
