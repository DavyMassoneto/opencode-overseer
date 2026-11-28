import { type ClosedWindow, initialWorkState, type ReviewWorkState } from "../work"
import { ONE, ZERO } from "./constants"
import {
  type ChildReviewState,
  type MaybeClosedWindow,
  type MaybeObjectiveKey,
  type ReviewScheduleState,
} from "./types"

export function childOf(state: ReviewScheduleState, childID: string): ChildReviewState {
  const found = state.children.get(childID)
  if (found) {
    return found
  }
  const work: ReviewWorkState = initialWorkState(state.config.thresholds)
  return { childID, parentID: null, work, findings: [], inFlight: false, waiting: null }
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

export function coalescedWindow(waiting: MaybeClosedWindow, window: ClosedWindow): ClosedWindow {
  if (!waiting || waiting.objectiveKey !== window.objectiveKey) {
    return window
  }
  return { ...window, events: [...waiting.events, ...window.events] }
}

export function objectiveKeyOf(work: ReviewWorkState): MaybeObjectiveKey {
  const objective = work.objective
  if (!objective) {
    return null
  }
  return objective.key
}
