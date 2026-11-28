import { expect, test } from "vitest"
import { initialWorkState, type ReviewEvent } from "../internal"
import {
  applied,
  automationEnqueued,
  cancelled,
  compacted,
  delivered,
  foregroundRecorded,
  INBOX_FIRST,
  idle,
  OBJECTIVE_FIRST,
  startedState,
  stepEnded,
  stepFailed,
  syntheticEnqueued,
  textFinished,
  thresholds,
  tokens,
  toolFinished,
  userEnqueued,
} from "./fixtures"

const WIDE = thresholds(10_000, 10)

test("the estimate adds the output plus the input beyond the previous base", () => {
  const first = applied(startedState(WIDE, "delegation"), [stepEnded("step-1", "msg_a1", tokens(900, 50, 0, 0))])
  expect(first.work).toBe(50)
  expect(first.base).toBe(950)
  const second = applied(first, [stepEnded("step-2", "msg_a2", tokens(1_200, 80, 10, 20))])
  expect(second.work).toBe(410)
  expect(second.base).toBe(1_310)
})

test("a step without input leaves the base unknown and adds only its output", () => {
  const state = applied(startedState(WIDE, "delegation"), [
    stepEnded("step-1", "msg_a1", tokens(0, 25, 0, 0)),
    stepEnded("step-2", "msg_a2", tokens(500, 10, 0, 0)),
  ])
  expect(state.work).toBe(35)
  expect(state.base).toBe(510)
})

test("a repeated step id is counted once", () => {
  const repeated = stepEnded("step-1", "msg_a1", tokens(0, 100, 0, 0))
  expect(applied(startedState(WIDE, "delegation"), [repeated, repeated]).work).toBe(100)
})

test("eighty finished calls inside one step close nothing until the step ends", () => {
  const events: Array<ReviewEvent> = []
  for (let index = 1; index <= 80; index += 1) {
    events.push(toolFinished("msg_a1", `call-${String(index)}`, "shell"))
  }
  const open = applied(startedState(thresholds(40_000, 80), "delegation"), events)
  expect([open.windows.length, open.calls]).toEqual([0, 80])
  const closed = applied(open, [stepEnded("step-1", "msg_a1", tokens(0, 1, 0, 0))])
  expect(closed.windows.map((item) => [item.reason, item.events.length])).toEqual([["threshold", 80]])
})

test("the token threshold closes a window with a single step", () => {
  const state = applied(startedState(thresholds(1_000, 10), "delegation"), [
    textFinished("msg_a1", "working"),
    stepEnded("step-1", "msg_a1", tokens(0, 1_000, 0, 0)),
  ])
  expect(state.windows.length).toBe(1)
  expect(state.windows[0]?.events.length).toBe(1)
  expect(state.work).toBe(0)
})

test("the idle window rounds the half of odd thresholds up", () => {
  const work = applied(startedState(thresholds(1_001, 5), "delegation"), [
    textFinished("msg_a1", "half"),
    stepEnded("step-1", "msg_a1", tokens(0, 500, 0, 0)),
    idle(),
  ])
  expect(work.windows.length).toBe(0)
  const calls = applied(startedState(thresholds(10_000, 5), "delegation"), [
    toolFinished("msg_a1", "call-1", "shell"),
    toolFinished("msg_a1", "call-2", "shell"),
    idle(),
  ])
  expect(calls.windows.length).toBe(0)
  const reached = applied(work, [stepEnded("step-2", "msg_a2", tokens(0, 1, 0, 0)), idle()])
  expect(reached.windows.map((item) => item.reason)).toEqual(["idle"])
  const alsoCalls = applied(calls, [toolFinished("msg_a1", "call-3", "shell"), idle()])
  expect(alsoCalls.windows.map((item) => item.reason)).toEqual(["idle"])
})

test("a tail below the half stays for the same objective", () => {
  const state = applied(startedState(thresholds(1_001, 10), "delegation"), [
    textFinished("msg_a1", "tail"),
    stepEnded("step-1", "msg_a1", tokens(0, 499, 0, 0)),
    idle(),
  ])
  expect(state.windows.length).toBe(0)
  expect(state.events.map((item) => item.ref)).toEqual(["e1"])
  const reached = applied(state, [stepEnded("step-2", "msg_a2", tokens(0, 502, 0, 0))])
  expect(reached.windows[0]?.events.map((item) => item.ref)).toEqual(["e1"])
})

test("a duplicate idle closes nothing", () => {
  const state = applied(startedState(thresholds(100, 10), "delegation"), [
    textFinished("msg_a1", "work"),
    stepEnded("step-1", "msg_a1", tokens(0, 60, 0, 0)),
    idle(),
  ])
  expect(state.windows.length).toBe(1)
  expect(applied(state, [idle()]).windows.length).toBe(1)
})

test("a finished compaction clears only the base", () => {
  const state = applied(startedState(WIDE, "delegation"), [
    textFinished("msg_a1", "before"),
    stepEnded("step-1", "msg_a1", tokens(1_000, 100, 0, 0)),
    compacted(),
  ])
  expect(state.base).toBe(null)
  expect(state.work).toBe(100)
  expect(state.events.length).toBe(1)
  expect(state.objective?.key).toBe(OBJECTIVE_FIRST)
  expect(applied(state, [stepEnded("step-2", "msg_a2", tokens(2_000, 50, 0, 0))]).work).toBe(150)
})

test("a failed step is evidence and is not counted as a finished step", () => {
  const state = applied(startedState(WIDE, "delegation"), [
    stepFailed("step-1", "msg_a1", "provider error"),
    stepEnded("step-1", "msg_a1", tokens(0, 900, 0, 0)),
  ])
  expect(state.work).toBe(0)
  expect(state.events.map((item) => item.event.kind)).toEqual(["failed-step"])
  expect(state.windows.length).toBe(0)
})

test("the collected events keep causal order and window-local references", () => {
  const state = applied(startedState(WIDE, "delegation"), [
    textFinished("msg_a1", "first"),
    toolFinished("msg_a1", "call-1", "read"),
    stepFailed("step-1", "msg_a2", "boom"),
    foregroundRecorded("msg_a3", "call-2", "shell wait"),
  ])
  expect(state.events.map((item) => item.ref)).toEqual(["e1", "e2", "e3", "e4"])
  expect(state.events.map((item) => item.event.kind)).toEqual([
    "assistant-text",
    "tool-call",
    "failed-step",
    "foreground-notice",
  ])
  expect(state.events.map((item) => item.event.messageID)).toEqual(["msg_a1", "msg_a1", "msg_a2", "msg_a3"])
})

test("a foreground notice is a fact that closes no window", () => {
  const state = applied(startedState(thresholds(100, 10), "delegation"), [
    textFinished("msg_a1", "work"),
    stepEnded("step-1", "msg_a1", tokens(0, 60, 0, 0)),
    foregroundRecorded("msg_a2", "call-1", "shell wait"),
    foregroundRecorded("msg_a2", "call-1", "shell wait"),
  ])
  expect(state.windows.length).toBe(0)
  expect(state.events.length).toBe(3)
})

test("the objective is remembered on enqueue and set only on delivery", () => {
  const enqueued = applied(initialWorkState(WIDE), [userEnqueued(INBOX_FIRST, "delegation")])
  expect(enqueued.objective).toBe(null)
  const deliveredState = applied(enqueued, [delivered(INBOX_FIRST, OBJECTIVE_FIRST)])
  expect(deliveredState.objective).toEqual({ key: OBJECTIVE_FIRST, initial: "delegation", latest: "delegation" })
})

test("a cancelled message never becomes the objective", () => {
  const state = applied(initialWorkState(WIDE), [
    userEnqueued(INBOX_FIRST, "delegation"),
    cancelled(INBOX_FIRST),
    delivered(INBOX_FIRST, OBJECTIVE_FIRST),
  ])
  expect(state.objective).toBe(null)
  expect(state.inbox.size).toBe(0)
})

test("synthetic and automation messages never change the objective", () => {
  const state = applied(initialWorkState(WIDE), [
    syntheticEnqueued("inbox-2", "notice"),
    delivered("inbox-2", "msg_synthetic"),
    automationEnqueued("inbox-3", "job"),
    delivered("inbox-3", "msg_automation"),
  ])
  expect(state.objective).toBe(null)
  const started = applied(state, [userEnqueued(INBOX_FIRST, "delegation"), delivered(INBOX_FIRST, OBJECTIVE_FIRST)])
  const reentry = applied(started, [syntheticEnqueued("inbox-4", "notice"), delivered("inbox-4", "msg_synthetic-2")])
  expect(reentry.objective?.key).toBe(OBJECTIVE_FIRST)
})

test("a new objective discards the counters, events and pending windows", () => {
  const state = applied(startedState(thresholds(100, 10), "first delegation"), [
    textFinished("msg_a1", "old"),
    stepEnded("step-1", "msg_a1", tokens(0, 150, 0, 0)),
    userEnqueued("inbox-2", "continue the test"),
    delivered("inbox-2", "msg_objective-2"),
  ])
  expect([state.windows.length, state.events.length, state.work, state.calls]).toEqual([0, 0, 0, 0])
  expect(state.objective?.key).toBe("msg_objective-2")
  expect(state.objective?.initial).toBe("first delegation")
  expect(state.objective?.latest).toBe("continue the test")
})

test("work arriving after a window closes belongs to the next one", () => {
  const state = applied(startedState(thresholds(30, 10), "delegation"), [
    textFinished("msg_a1", "first window"),
    stepEnded("step-1", "msg_a1", tokens(0, 120, 0, 0)),
    textFinished("msg_a2", "second window"),
    stepEnded("step-2", "msg_a2", tokens(120, 30, 0, 0)),
  ])
  expect(state.windows.length).toBe(2)
  expect(state.windows[0]?.events[0]?.event.messageID).toBe("msg_a1")
  expect(state.windows[1]?.events.map((item) => item.ref)).toEqual(["e1"])
  expect(state.windows[1]?.events[0]?.event.messageID).toBe("msg_a2")
  const later = applied(state, [textFinished("msg_a3", "third"), stepEnded("step-3", "msg_a3", tokens(150, 5, 0, 0))])
  expect([later.windows.length, later.events.length]).toEqual([2, 1])
})
