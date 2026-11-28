import {
  initialWorkState,
  type ReviewEvent,
  type ReviewWorkState,
  reduceWork,
  type Tokens,
  type WorkThresholds,
} from "../internal"

export const INBOX_FIRST = "inbox-1"
export const OBJECTIVE_FIRST = "msg_objective-1"

export function tokens(input: number, output: number, cacheRead: number, cacheWrite: number): Tokens {
  return { input, output, cacheRead, cacheWrite }
}

export function thresholds(workTokens: number, toolCalls: number): WorkThresholds {
  return { workTokens, toolCalls }
}

export function userEnqueued(inboxID: string, text: string): ReviewEvent {
  return { kind: "inbox-enqueued", inboxID, source: "user", text }
}

export function syntheticEnqueued(inboxID: string, text: string): ReviewEvent {
  return { kind: "inbox-enqueued", inboxID, source: "synthetic", text }
}

export function automationEnqueued(inboxID: string, text: string): ReviewEvent {
  return { kind: "inbox-enqueued", inboxID, source: "automation", text }
}

export function delivered(inboxID: string, messageID: string): ReviewEvent {
  return { kind: "inbox-delivered", inboxID, messageID }
}

export function cancelled(inboxID: string): ReviewEvent {
  return { kind: "inbox-cancelled", inboxID }
}

export function stepEnded(stepID: string, messageID: string, usage: Tokens): ReviewEvent {
  return { kind: "step-ended", stepID, messageID, tokens: usage }
}

export function stepFailed(stepID: string, messageID: string, detail: string): ReviewEvent {
  return { kind: "step-failed", stepID, messageID, detail }
}

export function toolFinished(messageID: string, callID: string, tool: string): ReviewEvent {
  return { kind: "tool-finished", messageID, callID, tool, input: "{}", status: "completed", output: "ok" }
}

export function textFinished(messageID: string, text: string): ReviewEvent {
  return { kind: "text-finished", messageID, text }
}

export function foregroundRecorded(messageID: string, callID: string, text: string): ReviewEvent {
  return { kind: "foreground-recorded", messageID, callID, text }
}

export function compacted(): ReviewEvent {
  return { kind: "compaction-finished" }
}

export function idle(): ReviewEvent {
  return { kind: "idle" }
}

export function applied(state: ReviewWorkState, events: ReadonlyArray<ReviewEvent>): ReviewWorkState {
  let next = state
  for (const event of events) {
    next = reduceWork(next, event)
  }
  return next
}

export function startedState(limits: WorkThresholds, delegation: string): ReviewWorkState {
  const first = userEnqueued(INBOX_FIRST, delegation)
  const objective = delivered(INBOX_FIRST, OBJECTIVE_FIRST)
  return applied(initialWorkState(limits), [first, objective])
}
