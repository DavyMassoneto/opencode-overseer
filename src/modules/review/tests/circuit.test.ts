import { expect, test } from "vitest"
import { closedCircuit, DIAGNOSTIC_KIND, recordJudgeOutcome } from "../internal"
import { CANARY, circuitMessage, recordOf } from "./runtime-fixtures"

test("an authentication failure opens the circuit at once with one local diagnostic", () => {
  const transition = recordJudgeOutcome(closedCircuit(), "authentication-failure")
  expect(transition.state.open).toBe(true)
  expect(transition.diagnostic).toEqual({
    kind: DIAGNOSTIC_KIND,
    category: "authentication-failure",
    message: circuitMessage("authentication-failure"),
  })
  expect(transition.diagnostic?.message).not.toContain(CANARY)
})

test("a missing model opens the circuit at once with one local diagnostic", () => {
  const transition = recordJudgeOutcome(closedCircuit(), "model-not-found")
  expect(transition.state.open).toBe(true)
  expect(transition.diagnostic?.message).toBe(circuitMessage("model-not-found"))
})

test("the third consecutive transient failure opens the circuit only then", () => {
  const first = recordJudgeOutcome(closedCircuit(), "transport-failure")
  const second = recordJudgeOutcome(first.state, "timeout")
  const third = recordJudgeOutcome(second.state, "invalid-output")
  expect([first.state.open, second.state.open, third.state.open]).toEqual([false, false, true])
  expect([first.diagnostic, second.diagnostic, third.diagnostic]).toEqual([null, null, recordOf("invalid-output")])
})

test("a success between failures resets the consecutive count", () => {
  let state = recordJudgeOutcome(closedCircuit(), "transport-failure").state
  state = recordJudgeOutcome(state, "timeout").state
  state = recordJudgeOutcome(state, "success").state
  const second = recordJudgeOutcome(state, "invalid-output")
  const third = recordJudgeOutcome(second.state, "transport-failure")
  const fourth = recordJudgeOutcome(third.state, "timeout")
  expect([second.state.open, third.state.open, fourth.state.open]).toEqual([false, false, true])
  expect([second.diagnostic, third.diagnostic, fourth.diagnostic]).toEqual([null, null, recordOf("timeout")])
})

test("an open circuit stays open and yields no further diagnostic", () => {
  const opened = recordJudgeOutcome(closedCircuit(), "model-not-found")
  const success = recordJudgeOutcome(opened.state, "success")
  const failure = recordJudgeOutcome(success.state, "transport-failure")
  expect([success.state.open, failure.state.open]).toEqual([true, true])
  expect([success.diagnostic, failure.diagnostic]).toEqual([null, null])
})
