import {
  MINIMUM_PENDING_CALLS,
  MINIMUM_WINDOW_COUNT,
  REASON_IDLE,
  REASON_THRESHOLD,
  REF_PREFIX,
  ZERO_COUNT,
} from "./constants"
import {
  type ClosedWindow,
  type CollectedEvent,
  type CutReason,
  type MaybeCutReason,
  type ReviewWorkState,
  type WorkEvent,
  type WorkThresholds,
} from "./types"

export function appendEvent(events: ReadonlyArray<CollectedEvent>, event: WorkEvent): ReadonlyArray<CollectedEvent> {
  const ref = REF_PREFIX + String(events.length + MINIMUM_WINDOW_COUNT)
  const collected: CollectedEvent = { ref, event }
  return [...events, collected]
}

export function stepCutReason(thresholds: WorkThresholds, work: number, calls: number): MaybeCutReason {
  if (work >= thresholds.workTokens) {
    return REASON_THRESHOLD
  }
  if (calls >= thresholds.toolCalls) {
    return REASON_THRESHOLD
  }
  return null
}

export function idleCutReason(calls: number): MaybeCutReason {
  if (calls >= MINIMUM_PENDING_CALLS) {
    return REASON_IDLE
  }
  return null
}

export function closeWindow(state: ReviewWorkState, reason: CutReason): ReviewWorkState {
  const objective = state.objective
  if (!objective) {
    return state
  }
  const window: ClosedWindow = {
    objectiveKey: objective.key,
    initial: objective.initial,
    latest: objective.latest,
    events: state.events,
    reason,
  }
  return {
    ...state,
    work: ZERO_COUNT,
    calls: ZERO_COUNT,
    events: [],
    windows: [...state.windows, window],
  }
}
