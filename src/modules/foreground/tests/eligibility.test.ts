import { expect, test } from "vitest"
import { reduce } from "../internal"
import { initialState } from "../public"
import { childSession, shellCall, shellCreated, shellProgress } from "./fixtures"

const THRESHOLD_MS = 2_000

function armedAfterSequence(): ReadonlyArray<string> {
  let state = initialState(THRESHOLD_MS)
  const sequence = [
    childSession(1_000, "child-1", "parent-1"),
    shellCall(1_010, "call-1", false, false),
    shellCreated(1_020, "shell-1", 1_020),
  ]
  for (const observation of sequence) {
    state = reduce(state, observation).state
  }
  return reduce(state, shellProgress(1_100, "call-1", "shell-1")).actions.map((action) => action.kind)
}

test("a direct foreground shell of a child is armed once", () => {
  const actions = armedAfterSequence()
  expect(actions).toEqual(["arm"])
})

test("code mode calls are not armed", () => {
  let state = initialState(THRESHOLD_MS)
  state = reduce(state, childSession(1_000, "child-1", "parent-1")).state
  state = reduce(state, shellCall(1_010, "call-1", true, false)).state
  state = reduce(state, shellCreated(1_020, "shell-1", 1_020)).state
  expect(reduce(state, shellProgress(1_100, "call-1", "shell-1")).actions).toEqual([])
})

test("a background shell is not armed", () => {
  let state = initialState(THRESHOLD_MS)
  state = reduce(state, childSession(1_000, "child-1", "parent-1")).state
  state = reduce(state, shellCall(1_010, "call-1", false, true)).state
  state = reduce(state, shellCreated(1_020, "shell-1", 1_020)).state
  expect(reduce(state, shellProgress(1_100, "call-1", "shell-1")).actions).toEqual([])
})

test("a shell of the root session is not armed", () => {
  let state = initialState(THRESHOLD_MS)
  state = reduce(state, shellCall(1_010, "call-1", false, false)).state
  state = reduce(state, shellCreated(1_020, "shell-1", 1_020)).state
  expect(reduce(state, shellProgress(1_100, "call-1", "shell-1")).actions).toEqual([])
})

test("a call without the progress triple is not armed", () => {
  let state = initialState(THRESHOLD_MS)
  state = reduce(state, childSession(1_000, "child-1", "parent-1")).state
  state = reduce(state, shellCall(1_010, "call-1", false, false)).state
  state = reduce(state, shellCreated(1_020, "shell-1", 1_020)).state
  expect(state.calls.size).toBe(1)
  expect(state.calls.get("call-1")?.phase).toBe("seen")
})

test("the deadline counts from the process start, not from the observation", () => {
  let state = initialState(THRESHOLD_MS)
  state = reduce(state, childSession(1_000, "child-1", "parent-1")).state
  state = reduce(state, shellCall(1_010, "call-1", false, false)).state
  state = reduce(state, shellCreated(1_020, "shell-1", 1_020)).state
  const reduction = reduce(state, shellProgress(1_500, "call-1", "shell-1"))
  expect(reduction.actions).toEqual([{ kind: "arm", callID: "call-1", delayMs: 1_520 }])
})
