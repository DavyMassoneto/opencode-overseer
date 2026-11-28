import { type SentFinding } from "../verdict"
import { type ClosedWindow, initialWorkState, type ReviewWorkState } from "../work"
import { ONE, ZERO } from "./constants"
import {
  type ChildReviewState,
  type FindingsByObjective,
  type MaybeClosedWindow,
  type ReviewScheduleState,
  type WaitingWindows,
} from "./types"

export function childOf(state: ReviewScheduleState, childID: string): ChildReviewState {
  const found = state.children.get(childID)
  if (found) {
    return found
  }
  const work: ReviewWorkState = initialWorkState(state.config.thresholds)
  return {
    childID,
    parentID: null,
    work,
    findings: new Map<string, ReadonlyArray<SentFinding>>(),
    inFlight: false,
    waiting: [],
  }
}

export function putChild(state: ReviewScheduleState, child: ChildReviewState): ReviewScheduleState {
  const children = new Map(state.children)
  children.set(child.childID, child)
  return { ...state, children }
}

export function releasedState(state: ReviewScheduleState, child: ChildReviewState): ReviewScheduleState {
  if (!child.inFlight) {
    return state
  }
  const inFlight = state.inFlight > ZERO ? state.inFlight - ONE : ZERO
  return { ...putChild(state, { ...child, inFlight: false }), inFlight }
}

export function coalescedWindow(previous: ClosedWindow, window: ClosedWindow): ClosedWindow {
  return { ...window, events: [...previous.events, ...window.events] }
}

export function findingsOf(findings: FindingsByObjective, objectiveKey: string): ReadonlyArray<SentFinding> {
  const found = findings.get(objectiveKey)
  if (found) {
    return found
  }
  return []
}

export function withFinding(
  findings: FindingsByObjective,
  objectiveKey: string,
  finding: SentFinding,
): FindingsByObjective {
  const next = new Map(findings)
  next.set(objectiveKey, [...findingsOf(findings, objectiveKey), finding])
  return next
}

export function firstWaiting(waiting: WaitingWindows): MaybeClosedWindow {
  for (const window of waiting) {
    return window
  }
  return null
}

export function consumedWaiting(waiting: WaitingWindows): WaitingWindows {
  return waiting.slice(ONE)
}

export function queuedWindow(waiting: WaitingWindows, window: ClosedWindow): WaitingWindows {
  const last = lastWaiting(waiting)
  if (!last || last.objectiveKey !== window.objectiveKey) {
    return [...waiting, window]
  }
  const kept = waiting.slice(ZERO, waiting.length - ONE)
  return [...kept, coalescedWindow(last, window)]
}

function lastWaiting(waiting: WaitingWindows): MaybeClosedWindow {
  let last: MaybeClosedWindow = null
  for (const window of waiting) {
    last = window
  }
  return last
}
