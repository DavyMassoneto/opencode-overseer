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
  silentOutcome,
  startedWith,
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
  expect(second.state.children.get(CHILD_A)?.waiting?.events.length).toBe(1)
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
  expect(third.state.children.get(CHILD_C)?.waiting?.events.length).toBe(1)
})

test("windows waiting for the same child and objective coalesce into the newest boundary", () => {
  const started = startedWith(3, CHILD_A, PARENT_A, OBJECTIVE_ONE)
  const waited = closed(started.state, CHILD_A, PARENT_A, windowOf(OBJECTIVE_ONE, REF_TWO))
  const coalesced = closed(waited.state, CHILD_A, PARENT_A, windowOf(OBJECTIVE_ONE, "e3"))
  expect(coalesced.state.children.get(CHILD_A)?.waiting?.events.map((item) => item.ref)).toEqual([REF_TWO, "e3"])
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

test("a window of a superseded objective is dropped", () => {
  const state = scheduled(emptySchedule(3), CHILD_A, OBJECTIVE_TWO)
  const reduction = closed(state, CHILD_A, PARENT_A, windowOf(OBJECTIVE_ONE, REF_ONE))
  expect(reduction.actions).toEqual([])
  expect(reduction.state.inFlight).toBe(0)
})

test("a result arriving for a superseded objective is discarded", () => {
  const started = startedWith(3, CHILD_A, PARENT_A, OBJECTIVE_ONE)
  const changed = workChanged(started.state, CHILD_A, OBJECTIVE_TWO)
  expect(kindsOf(changed.actions)).toEqual([ACTION_ABORT_INFERENCE])
  const late = findingOutcome(changed.state, CHILD_A, PARENT_A, OBJECTIVE_ONE)
  expect(late.actions).toEqual([])
  expect(late.state.children.get(CHILD_A)?.findings).toEqual([])
  expect(late.state.inFlight).toBe(0)
})

test("the cap of notices stops further inferences for the objective", () => {
  const started = startedWith(1, CHILD_A, PARENT_A, OBJECTIVE_ONE)
  const delivered = findingOutcome(started.state, CHILD_A, PARENT_A, OBJECTIVE_ONE)
  expect(kindsOf(delivered.actions)).toEqual([ACTION_DELIVER_NOTICE])
  const next = closed(delivered.state, CHILD_A, PARENT_A, windowOf(OBJECTIVE_ONE, REF_TWO))
  expect(next.actions).toEqual([])
  expect(next.state.inFlight).toBe(0)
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
