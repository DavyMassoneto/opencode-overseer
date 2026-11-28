import { expect, test } from "vitest"
import {
  ACTION_ABORT_INFERENCE,
  ACTION_DELIVER_NOTICE,
  ACTION_START_INFERENCE,
  ACTION_WRITE_DIAGNOSTIC,
  INPUT_INFERENCE_FAILURE,
  type InferenceOutcomeInput,
  type ReviewAction,
  withDeletion,
  withInferenceOutcome,
  withUnload,
} from "../internal"
import {
  CHILD_A,
  CHILD_B,
  CHILD_C,
  closed,
  emptySchedule,
  findingOutcome,
  OBJECTIVE_ONE,
  OBJECTIVE_TWO,
  PARENT_A,
  PARENT_B,
  REF_ONE,
  REF_TWO,
  recordOf,
  scheduled,
  sentOf,
  silentOutcome,
  startedWith,
  waitingRefsOf,
  windowOf,
  workChanged,
} from "./runtime-fixtures"

function kindsOf(actions: ReadonlyArray<ReviewAction>): ReadonlyArray<string> {
  return actions.map((action) => action.kind)
}

test("a child has at most one inference in flight", () => {
  const started = startedWith(3, CHILD_A, PARENT_A, OBJECTIVE_ONE)
  expect(kindsOf(started.actions)).toEqual([ACTION_START_INFERENCE])
  const second = closed(started.state, CHILD_A, PARENT_A, windowOf(OBJECTIVE_ONE, REF_TWO))
  expect(second.actions).toEqual([])
  expect(second.state.inFlight).toBe(1)
  expect(waitingRefsOf(second.state, CHILD_A)).toEqual([REF_TWO])
})

test("the instance runs two inferences at once and waits with the third", () => {
  let state = scheduled(emptySchedule(3), CHILD_A, OBJECTIVE_ONE)
  state = scheduled(state, CHILD_B, OBJECTIVE_ONE)
  state = scheduled(state, CHILD_C, OBJECTIVE_ONE)
  const first = closed(state, CHILD_A, PARENT_A, windowOf(OBJECTIVE_ONE, REF_ONE))
  const second = closed(first.state, CHILD_B, PARENT_B, windowOf(OBJECTIVE_ONE, REF_ONE))
  const third = closed(second.state, CHILD_C, PARENT_A, windowOf(OBJECTIVE_ONE, REF_ONE))
  expect([first.actions.length, second.actions.length, third.actions.length]).toEqual([1, 1, 0])
  expect(third.state.inFlight).toBe(2)
  expect(waitingRefsOf(third.state, CHILD_C)).toEqual([REF_ONE])
})

test("windows waiting for the same child and objective coalesce into the newest boundary", () => {
  const started = startedWith(3, CHILD_A, PARENT_A, OBJECTIVE_ONE)
  const waited = closed(started.state, CHILD_A, PARENT_A, windowOf(OBJECTIVE_ONE, REF_TWO))
  const coalesced = closed(waited.state, CHILD_A, PARENT_A, windowOf(OBJECTIVE_ONE, "e3"))
  expect(waitingRefsOf(coalesced.state, CHILD_A)).toEqual([REF_TWO, "e3"])
  const resumed = silentOutcome(coalesced.state, CHILD_A, OBJECTIVE_ONE)
  expect(kindsOf(resumed.actions)).toEqual([ACTION_START_INFERENCE])
  const refs: Array<string> = []
  const action = resumed.actions[0]
  if (action && action.kind === ACTION_START_INFERENCE) {
    refs.push(...action.window.events.map((item) => item.ref))
    expect(action.parentID).toBe(PARENT_A)
  }
  expect(refs).toEqual([REF_TWO, "e3"])
})

test("a window of a previous objective is scheduled after a newer objective exists", () => {
  const state = scheduled(emptySchedule(3), CHILD_A, OBJECTIVE_TWO)
  const reduction = closed(state, CHILD_A, PARENT_A, windowOf(OBJECTIVE_ONE, REF_ONE))
  expect(kindsOf(reduction.actions)).toEqual([ACTION_START_INFERENCE])
  const action = reduction.actions[0]
  if (action && action.kind === ACTION_START_INFERENCE) {
    expect(action.objectiveKey).toBe(OBJECTIVE_ONE)
  }
})

test("a finding for a previous objective is delivered after a newer objective exists", () => {
  const started = startedWith(3, CHILD_A, PARENT_A, OBJECTIVE_ONE)
  const changed = workChanged(started.state, CHILD_A, OBJECTIVE_TWO)
  expect(changed.actions).toEqual([])
  const late = findingOutcome(changed.state, CHILD_A, PARENT_A, OBJECTIVE_ONE)
  expect(kindsOf(late.actions)).toEqual([ACTION_DELIVER_NOTICE])
  expect(sentOf(late.state, CHILD_A, OBJECTIVE_ONE)).toHaveLength(1)
  expect(sentOf(late.state, CHILD_A, OBJECTIVE_TWO)).toHaveLength(0)
  expect(late.state.inFlight).toBe(0)
})

test("a window of a previous objective waits for the child instead of being dropped", () => {
  const started = startedWith(3, CHILD_A, PARENT_A, OBJECTIVE_ONE)
  const changed = workChanged(started.state, CHILD_A, OBJECTIVE_TWO)
  const queued = closed(changed.state, CHILD_A, PARENT_A, windowOf(OBJECTIVE_ONE, REF_TWO))
  expect(queued.actions).toEqual([])
  expect(waitingRefsOf(queued.state, CHILD_A)).toEqual([REF_TWO])
  const resumed = silentOutcome(queued.state, CHILD_A, OBJECTIVE_ONE)
  expect(kindsOf(resumed.actions)).toEqual([ACTION_START_INFERENCE])
})

test("the cap of notices stops further inferences for that objective only", () => {
  const started = startedWith(1, CHILD_A, PARENT_A, OBJECTIVE_ONE)
  const delivered = findingOutcome(started.state, CHILD_A, PARENT_A, OBJECTIVE_ONE)
  expect(kindsOf(delivered.actions)).toEqual([ACTION_DELIVER_NOTICE])
  const next = closed(delivered.state, CHILD_A, PARENT_A, windowOf(OBJECTIVE_ONE, REF_TWO))
  expect(next.actions).toEqual([])
  expect(next.state.inFlight).toBe(0)
  const other = closed(delivered.state, CHILD_A, PARENT_A, windowOf(OBJECTIVE_TWO, REF_TWO))
  expect(kindsOf(other.actions)).toEqual([ACTION_START_INFERENCE])
})

test("deduplication stops only the repeated finding of the same objective", () => {
  const started = startedWith(3, CHILD_A, PARENT_A, OBJECTIVE_ONE)
  const delivered = findingOutcome(started.state, CHILD_A, PARENT_A, OBJECTIVE_ONE)
  const next = closed(delivered.state, CHILD_A, PARENT_A, windowOf(OBJECTIVE_ONE, REF_TWO))
  const duplicate = findingOutcome(next.state, CHILD_A, PARENT_A, OBJECTIVE_ONE)
  expect(duplicate.actions).toEqual([])
  expect(sentOf(duplicate.state, CHILD_A, OBJECTIVE_ONE)).toHaveLength(1)
  const other = closed(delivered.state, CHILD_A, PARENT_A, windowOf(OBJECTIVE_TWO, REF_TWO))
  const fresh = findingOutcome(other.state, CHILD_A, PARENT_A, OBJECTIVE_TWO)
  expect(kindsOf(fresh.actions)).toEqual([ACTION_DELIVER_NOTICE])
  expect(sentOf(fresh.state, CHILD_A, OBJECTIVE_TWO)).toHaveLength(1)
})

test("an open circuit starts no further inference", () => {
  const started = startedWith(3, CHILD_A, PARENT_A, OBJECTIVE_ONE)
  const input: InferenceOutcomeInput = {
    kind: INPUT_INFERENCE_FAILURE,
    childID: CHILD_A,
    objectiveKey: OBJECTIVE_ONE,
    category: "authentication-failure",
  }
  const failed = withInferenceOutcome(started.state, input)
  expect(failed.state.circuit.open).toBe(true)
  expect(failed.actions).toEqual([{ kind: ACTION_WRITE_DIAGNOSTIC, record: recordOf("authentication-failure") }])
  const next = closed(failed.state, CHILD_A, PARENT_A, windowOf(OBJECTIVE_ONE, REF_TWO))
  expect(next.actions).toEqual([])
  expect(next.state.inFlight).toBe(0)
})

test("a deleted parent removes the child state and aborts its inference", () => {
  let state = scheduled(emptySchedule(3), CHILD_A, OBJECTIVE_ONE)
  state = scheduled(state, CHILD_B, OBJECTIVE_ONE)
  state = closed(state, CHILD_A, PARENT_A, windowOf(OBJECTIVE_ONE, REF_ONE)).state
  state = closed(state, CHILD_B, PARENT_B, windowOf(OBJECTIVE_ONE, REF_ONE)).state
  const reduction = withDeletion(state, { kind: "deletion", sessionID: PARENT_A })
  expect(kindsOf(reduction.actions)).toEqual([ACTION_ABORT_INFERENCE])
  expect(reduction.state.children.has(CHILD_A)).toBe(false)
  expect(reduction.state.children.has(CHILD_B)).toBe(true)
  expect(reduction.state.inFlight).toBe(1)
})

test("unload aborts every inference and clears the state", () => {
  let state = scheduled(emptySchedule(3), CHILD_A, OBJECTIVE_ONE)
  state = scheduled(state, CHILD_B, OBJECTIVE_ONE)
  state = closed(state, CHILD_A, PARENT_A, windowOf(OBJECTIVE_ONE, REF_ONE)).state
  state = closed(state, CHILD_B, PARENT_B, windowOf(OBJECTIVE_ONE, REF_ONE)).state
  const reduction = withUnload(state)
  expect(reduction.actions.length).toBe(2)
  expect(reduction.state.children.size).toBe(0)
  expect(reduction.state.inFlight).toBe(0)
})
