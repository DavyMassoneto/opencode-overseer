import { DECISION_ADMIT, decideFinding, type SentFinding, sentFinding } from "../verdict"
import { type ClosedWindow } from "../work"
import { closedCircuit, recordJudgeOutcome } from "./circuit"
import {
  ACTION_ABORT_INFERENCE,
  ACTION_DELIVER_NOTICE,
  ACTION_START_INFERENCE,
  ACTION_WRITE_DIAGNOSTIC,
  CATEGORY_SUCCESS,
  INPUT_INFERENCE_ABSTAINED,
  INPUT_INFERENCE_FAILURE,
  INPUT_INFERENCE_SILENT,
  MAX_IN_FLIGHT_PER_INSTANCE,
  ONE,
  ZERO,
} from "./constants"
import { childOf, coalescedWindow, objectiveKeyOf, putChild, releasedState } from "./state"
import {
  type AbortInferenceAction,
  type ChildReviewState,
  type DeletionInput,
  type DeliverNoticeAction,
  type InferenceFindingInput,
  type InferenceOutcomeInput,
  type JudgeFailureCategory,
  type ReviewAction,
  type ReviewConfig,
  type ReviewReduction,
  type ReviewScheduleState,
  type StartInferenceAction,
  type WindowClosedInput,
  type WorkInput,
  type WriteDiagnosticAction,
} from "./types"

export function initialScheduleState(config: ReviewConfig): ReviewScheduleState {
  return { config, children: new Map<string, ChildReviewState>(), inFlight: ZERO, circuit: closedCircuit() }
}

export function withWork(state: ReviewScheduleState, input: WorkInput): ReviewReduction {
  const child = childOf(state, input.childID)
  if (objectiveKeyOf(child.work) === objectiveKeyOf(input.work)) {
    return { state: putChild(state, { ...child, work: input.work }), actions: [] }
  }
  const restarted: ChildReviewState = { ...child, work: input.work, findings: [], waiting: null }
  if (child.inFlight) {
    return { state: putChild(state, restarted), actions: [abortAction(child.childID)] }
  }
  return { state: putChild(state, restarted), actions: [] }
}

export function withWindowClosed(state: ReviewScheduleState, input: WindowClosedInput): ReviewReduction {
  const child: ChildReviewState = { ...childOf(state, input.childID), parentID: input.parentID }
  const parentID = input.parentID
  const stale = input.window.objectiveKey !== objectiveKeyOf(child.work)
  const capped = state.circuit.open || child.findings.length >= state.config.maxNoticesPerObjective
  if (stale || capped || typeof parentID !== "string") {
    return { state: putChild(state, child), actions: [] }
  }
  if (child.inFlight || state.inFlight >= MAX_IN_FLIGHT_PER_INSTANCE) {
    const waiting = coalescedWindow(child.waiting, input.window)
    return { state: putChild(state, { ...child, waiting }), actions: [] }
  }
  return startInference(state, child, input.window, parentID)
}

export function withInferenceOutcome(state: ReviewScheduleState, input: InferenceOutcomeInput): ReviewReduction {
  const child = state.children.get(input.childID)
  if (!child) {
    return { state, actions: [] }
  }
  const released = releasedState(state, child)
  if (input.objectiveKey !== objectiveKeyOf(child.work)) {
    return promote(released)
  }
  if (input.kind === INPUT_INFERENCE_ABSTAINED) {
    return promote(released)
  }
  if (input.kind === INPUT_INFERENCE_SILENT) {
    return promote(successState(released))
  }
  if (input.kind === INPUT_INFERENCE_FAILURE) {
    return failureReduction(released, input.category)
  }
  return findingReduction(released, input)
}

export function withDeletion(state: ReviewScheduleState, input: DeletionInput): ReviewReduction {
  const children = new Map<string, ChildReviewState>()
  const actions: Array<ReviewAction> = []
  let inFlight = state.inFlight
  for (const child of state.children.values()) {
    if (child.childID === input.sessionID || child.parentID === input.sessionID) {
      if (child.inFlight) {
        actions.push(abortAction(child.childID))
        inFlight -= ONE
      }
    } else {
      children.set(child.childID, child)
    }
  }
  return { state: { ...state, children, inFlight }, actions }
}

export function withUnload(state: ReviewScheduleState): ReviewReduction {
  const actions: Array<ReviewAction> = []
  for (const child of state.children.values()) {
    if (child.inFlight) {
      actions.push(abortAction(child.childID))
    }
  }
  const cleared: ReviewScheduleState = { ...state, children: new Map<string, ChildReviewState>(), inFlight: ZERO }
  return { state: cleared, actions }
}

function startInference(
  state: ReviewScheduleState,
  child: ChildReviewState,
  window: ClosedWindow,
  parentID: string,
): ReviewReduction {
  const action: StartInferenceAction = {
    kind: ACTION_START_INFERENCE,
    childID: child.childID,
    parentID,
    objectiveKey: window.objectiveKey,
    window,
  }
  const started: ChildReviewState = { ...child, parentID, inFlight: true, waiting: null }
  return { state: { ...putChild(state, started), inFlight: state.inFlight + ONE }, actions: [action] }
}

function successState(state: ReviewScheduleState): ReviewScheduleState {
  return { ...state, circuit: recordJudgeOutcome(state.circuit, CATEGORY_SUCCESS).state }
}

function failureReduction(state: ReviewScheduleState, category: JudgeFailureCategory): ReviewReduction {
  const transition = recordJudgeOutcome(state.circuit, category)
  const promoted = promote({ ...state, circuit: transition.state })
  const diagnostic = transition.diagnostic
  if (!diagnostic) {
    return promoted
  }
  const action: WriteDiagnosticAction = { kind: ACTION_WRITE_DIAGNOSTIC, record: diagnostic }
  return { state: promoted.state, actions: [action, ...promoted.actions] }
}

function findingReduction(state: ReviewScheduleState, input: InferenceFindingInput): ReviewReduction {
  const succeeded = successState(state)
  const child = childOf(succeeded, input.childID)
  const decision = decideFinding(input.candidate, child.findings, succeeded.config.maxNoticesPerObjective)
  if (decision !== DECISION_ADMIT) {
    return promote(succeeded)
  }
  const findings: ReadonlyArray<SentFinding> = [...child.findings, sentFinding(input.candidate, input.notice.id)]
  const recorded = putChild(succeeded, { ...child, findings })
  const action: DeliverNoticeAction = { kind: ACTION_DELIVER_NOTICE, childID: child.childID, notice: input.notice }
  const promoted = promote(recorded)
  return { state: promoted.state, actions: [action, ...promoted.actions] }
}

function promote(state: ReviewScheduleState): ReviewReduction {
  let next = state
  const actions: Array<ReviewAction> = []
  for (const entry of state.children.values()) {
    const child = next.children.get(entry.childID)
    if (child) {
      const waiting = child.waiting
      const parentID = child.parentID
      const room = !next.circuit.open && next.inFlight < MAX_IN_FLIGHT_PER_INSTANCE
      const allowed = !child.inFlight && room && child.findings.length < next.config.maxNoticesPerObjective
      if (waiting && typeof parentID === "string" && allowed) {
        const reduction = startInference(next, child, waiting, parentID)
        next = reduction.state
        actions.push(...reduction.actions)
      }
    }
  }
  return { state: next, actions }
}

function abortAction(childID: string): AbortInferenceAction {
  return { kind: ACTION_ABORT_INFERENCE, childID }
}
