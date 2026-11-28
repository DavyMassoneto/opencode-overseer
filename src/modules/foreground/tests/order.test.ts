import { expect, test } from "vitest"
import { type ForegroundState, reduce } from "../internal"
import { initialState } from "../public"
import { callEvent, childSession, sessionSignal, shellCall, shellCreated, shellProgress, unload } from "./fixtures"

const THRESHOLD_MS = 2_000

function links(): ForegroundState {
  let next = reduce(initialState(THRESHOLD_MS), childSession(1_000, "child-1", "parent-1")).state
  next = reduce(next, shellCall(1_010, "call-1", false, false)).state
  return next
}

test("shell.created arriving before the progress still arms the call", () => {
  let state = initialState(THRESHOLD_MS)
  state = reduce(state, childSession(1_000, "child-1", "parent-1")).state
  state = reduce(state, shellCall(1_010, "call-1", false, false)).state
  state = reduce(state, shellProgress(1_100, "call-1", "shell-1")).state
  expect(reduce(state, shellCreated(1_050, "shell-1", 1_050)).actions.map((action) => action.kind)).toEqual(["arm"])
})

test("the after hook closes the call and cancels the deadline", () => {
  const state = reduce(links(), shellCreated(1_020, "shell-1", 1_020)).state
  const armed = reduce(state, shellProgress(1_100, "call-1", "shell-1")).state
  const reduction = reduce(armed, callEvent("tool-after", 1_300, "call-1"))
  expect(reduction.actions.map((action) => action.kind)).toEqual(["cancel"])
  expect(reduction.state.calls.get("call-1")?.phase).toBe("terminal")
})

test("a duplicate before does not create a second call", () => {
  const state = links()
  const duplicated = reduce(state, shellCall(1_040, "call-1", false, false)).state
  expect(duplicated.calls.size).toBe(1)
})

test("a progress after the terminal phase does not resurrect the call", () => {
  const state = reduce(links(), shellCreated(1_020, "shell-1", 1_020)).state
  const armed = reduce(state, shellProgress(1_100, "call-1", "shell-1")).state
  const closed = reduce(armed, callEvent("tool-success", 1_200, "call-1")).state
  expect(reduce(closed, shellProgress(1_300, "call-1", "shell-1")).actions).toEqual([])
})

test("the process exit closes the calls of that shell", () => {
  const state = reduce(links(), shellCreated(1_020, "shell-1", 1_020)).state
  const armed = reduce(state, shellProgress(1_100, "call-1", "shell-1")).state
  const reduction = reduce(armed, { kind: "shell-exited", at: 1_400, shellID: "shell-1" })
  expect(reduction.actions.map((action) => action.kind)).toEqual(["cancel"])
})

test("the idle of the child closes its call but the idle of the parent does not", () => {
  const state = reduce(links(), shellCreated(1_020, "shell-1", 1_020)).state
  const armed = reduce(state, shellProgress(1_100, "call-1", "shell-1")).state
  expect(reduce(armed, sessionSignal("session-idle", 1_300, "parent-1")).actions).toEqual([])
  expect(reduce(armed, sessionSignal("session-idle", 1_300, "child-1")).actions.map((a) => a.kind)).toEqual(["cancel"])
})

test("the deletion of the parent closes the call", () => {
  const state = reduce(links(), shellCreated(1_020, "shell-1", 1_020)).state
  const armed = reduce(state, shellProgress(1_100, "call-1", "shell-1")).state
  const reduction = reduce(armed, sessionSignal("session-deleted", 1_300, "parent-1"))
  expect(reduction.actions.map((action) => action.kind)).toEqual(["cancel"])
})

test("a late background flag terminates a call that is already armed", () => {
  const state = reduce(links(), shellCreated(1_020, "shell-1", 1_020)).state
  const armed = reduce(state, shellProgress(1_100, "call-1", "shell-1")).state
  const late = shellCall(1_200, "call-1", false, true)
  const reduction = reduce(armed, late)
  expect(reduction.actions.map((action) => action.kind)).toEqual(["cancel"])
  expect(reduction.state.calls.get("call-1")?.phase).toBe("terminal")
})

test("unload closes every armed call", () => {
  let state = reduce(links(), shellCreated(1_020, "shell-1", 1_020)).state
  state = reduce(state, shellProgress(1_100, "call-1", "shell-1")).state
  state = reduce(state, shellCall(1_110, "call-2", false, false)).state
  state = reduce(state, shellCreated(1_120, "shell-2", 1_120)).state
  state = reduce(state, shellProgress(1_130, "call-2", "shell-2")).state
  const reduction = reduce(state, unload(1_400))
  expect(reduction.actions.length).toBe(2)
  expect(reduction.state.calls.get("call-1")?.phase).toBe("terminal")
  expect(reduction.state.calls.get("call-2")?.phase).toBe("terminal")
})
