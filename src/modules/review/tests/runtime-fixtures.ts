import {
  buildReviewNotice,
  type ClosedWindow,
  type CollectedEvent,
  DIAGNOSTIC_KIND,
  DIAGNOSTIC_PREFIX,
  DIAGNOSTIC_SUFFIX,
  type DiagnosticRecord,
  type FindingCandidate,
  type FindingCode,
  findingsOf,
  initialScheduleState,
  initialWorkState,
  type JudgeFailureCategory,
  type NoticeTarget,
  type ReviewConfig,
  type ReviewReduction,
  type ReviewScheduleState,
  type ReviewWorkState,
  type SentFinding,
  type WindowClosedInput,
  withInferenceOutcome,
  withWindowClosed,
  withWork,
} from "../internal"
import { applied, delivered, INBOX_FIRST, thresholds, userEnqueued } from "./fixtures"

export const CHILD_A = "ses_child-a"
export const CHILD_B = "ses_child-b"
export const CHILD_C = "ses_child-c"
export const PARENT_A = "ses_parent-a"
export const PARENT_B = "ses_parent-b"
export const OBJECTIVE_ONE = "msg_objective-1"
export const OBJECTIVE_TWO = "msg_objective-2"
export const MESSAGE_ONE = "msg_a1"
export const REF_ONE = "e1"
export const REF_TWO = "e2"
export const CANARY = "sk-canary0000000000000000"

export function circuitMessage(category: JudgeFailureCategory): string {
  return DIAGNOSTIC_PREFIX + category + DIAGNOSTIC_SUFFIX
}

export function recordOf(category: JudgeFailureCategory): DiagnosticRecord {
  return { kind: DIAGNOSTIC_KIND, category, message: circuitMessage(category) }
}

export function reviewConfig(maxNoticesPerObjective: number): ReviewConfig {
  return { thresholds: thresholds(1_000, 10), maxNoticesPerObjective }
}

export function emptySchedule(maxNoticesPerObjective: number): ReviewScheduleState {
  return initialScheduleState(reviewConfig(maxNoticesPerObjective))
}

export function workOf(objectiveKey: string): ReviewWorkState {
  return applied(initialWorkState(thresholds(1_000, 10)), [
    userEnqueued(INBOX_FIRST, "delegation"),
    delivered(INBOX_FIRST, objectiveKey),
  ])
}

export function windowOf(objectiveKey: string, ref: string): ClosedWindow {
  const events: ReadonlyArray<CollectedEvent> = [
    {
      ref,
      event: {
        kind: "tool-call",
        messageID: MESSAGE_ONE,
        callID: `call-${ref}`,
        tool: "shell",
        input: "{}",
        status: "completed",
        output: "ok",
      },
    },
  ]
  return { objectiveKey, initial: "delegation", latest: "delegation", events, reason: "threshold" }
}

export function scheduled(state: ReviewScheduleState, childID: string, objectiveKey: string): ReviewScheduleState {
  return workChanged(state, childID, objectiveKey).state
}

export function workChanged(state: ReviewScheduleState, childID: string, objectiveKey: string): ReviewReduction {
  return withWork(state, { kind: "work", childID, work: workOf(objectiveKey) })
}

export function closed(
  state: ReviewScheduleState,
  childID: string,
  parentID: string,
  window: ClosedWindow,
): ReviewReduction {
  const input: WindowClosedInput = { kind: "window-closed", childID, parentID, window }
  return withWindowClosed(state, input)
}

export function startedWith(
  maxNoticesPerObjective: number,
  childID: string,
  parentID: string,
  objectiveKey: string,
): ReviewReduction {
  const state = scheduled(emptySchedule(maxNoticesPerObjective), childID, objectiveKey)
  return closed(state, childID, parentID, windowOf(objectiveKey, REF_ONE))
}

export function waitingRefsOf(state: ReviewScheduleState, childID: string): ReadonlyArray<string> {
  const child = state.children.get(childID)
  if (!child) {
    return []
  }
  const refs: Array<string> = []
  for (const window of child.waiting) {
    refs.push(...window.events.map((item) => item.ref))
  }
  return refs
}

export function sentOf(state: ReviewScheduleState, childID: string, objectiveKey: string): ReadonlyArray<SentFinding> {
  const child = state.children.get(childID)
  if (!child) {
    return []
  }
  return findingsOf(child.findings, objectiveKey)
}

export function silentOutcome(state: ReviewScheduleState, childID: string, objectiveKey: string): ReviewReduction {
  return withInferenceOutcome(state, { kind: "inference-silent", childID, objectiveKey })
}

export function candidateOf(code: FindingCode, messageID: string): FindingCandidate {
  return { code, reason: "agiu fora do escopo", evidence: [messageID] }
}

export function findingOutcome(
  state: ReviewScheduleState,
  childID: string,
  parentID: string,
  objectiveKey: string,
): ReviewReduction {
  const candidate = candidateOf("scope", MESSAGE_ONE)
  const target: NoticeTarget = { parentID, childID, objectiveKey }
  const notice = buildReviewNotice(target, candidate)
  return withInferenceOutcome(state, {
    kind: "inference-finding",
    childID,
    objectiveKey,
    candidate,
    notice,
  })
}
