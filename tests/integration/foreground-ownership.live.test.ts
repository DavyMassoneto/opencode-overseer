import { expect, test } from "vitest"
import {
  NOTICE_DESCRIPTION,
  newSession,
  noticesOf,
  noticesWithin,
  OBSERVATION_WINDOW_MS,
  promptAgent,
  SCENARIO_DEFAULTS,
  type Scenario,
  startScenario,
  waitForNotice,
} from "../fixtures"

const BLOCKED_WAIT_MS = 90_000

function delegationFor(command: string, childDelegates: boolean): string {
  if (childDelegates) {
    return `Delegate once with the subagent tool, agent overseer-test-child, and this description: delegate once more with the subagent tool, agent overseer-test-child, and this description: run this exact command with the shell tool and wait for it to finish, then report its output: ${command}. Never run the command yourself.`
  }
  return `Delegate once with the subagent tool, agent overseer-test-child, and this description: run this exact command with the shell tool and wait for it to finish, then report its output: ${command}. Never run the command yourself.`
}

function fixtureCommand(scenario: Scenario, index: number): string {
  const fixture = scenario.fixtures[index]
  if (!fixture) {
    throw new Error(`no fixture ${index}`)
  }
  return fixture.command
}

function childOf(scenario: Scenario, parentID: string): string {
  for (const entry of scenario.stream.events) {
    if (entry.event.type === "session.created" && entry.event.data.parentID === parentID) {
      const childID: string = entry.event.data.sessionID
      return childID
    }
  }
  throw new Error(`no child of ${parentID} was observed`)
}

function waitForPipe(scenario: Scenario, index: number): Promise<void> {
  const pipe = scenario.pipes[index]
  if (!pipe) {
    return Promise.reject(new Error(`no pipe ${index}`))
  }
  return new Promise((resolved, rejected) => {
    const timer = setTimeout(() => rejected(new Error(`fixture ${index} did not block`)), BLOCKED_WAIT_MS)
    pipe.arrived.then(
      () => {
        clearTimeout(timer)
        resolved()
      },
      (error: Error) => {
        clearTimeout(timer)
        rejected(error)
      },
    )
  })
}

test("a root shell, a deleted parent and a grandchild keep the notice on the immediate parent", async () => {
  const scenario = await startScenario({ ...SCENARIO_DEFAULTS, blockingCalls: 2, childMayDelegate: true })
  try {
    const root = await newSession(scenario, scenario.layout.project, "overseer phase1 root shell")
    await promptAgent(
      scenario,
      root,
      `Run this exact command with the shell tool and wait for it: ${fixtureCommand(scenario, 0)}`,
    )
    await waitForPipe(scenario, 0)
    expect(await noticesWithin(scenario.stream, NOTICE_DESCRIPTION, root, OBSERVATION_WINDOW_MS)).toBe(0)
    scenario.pipes[0]?.release()

    const doomed = await newSession(scenario, scenario.layout.project, "overseer phase1 deleted parent")
    await promptAgent(scenario, doomed, delegationFor(fixtureCommand(scenario, 1), false))
    await waitForPipe(scenario, 1)
    const doomedChild = childOf(scenario, doomed)
    await scenario.server.client.session.remove({ sessionID: doomed })
    scenario.pipes[1]?.release()
    expect(await noticesWithin(scenario.stream, NOTICE_DESCRIPTION, doomedChild, OBSERVATION_WINDOW_MS)).toBe(0)
  } finally {
    await scenario.close()
  }
}, 300_000)

test("two parents each receive exactly their own notice", async () => {
  const scenario = await startScenario({ ...SCENARIO_DEFAULTS, blockingCalls: 2 })
  try {
    const first = await newSession(scenario, scenario.layout.project, "overseer phase1 owner one")
    await promptAgent(scenario, first, delegationFor(fixtureCommand(scenario, 0), false))
    await waitForPipe(scenario, 0)
    await waitForNotice({ stream: scenario.stream, description: NOTICE_DESCRIPTION, sessionID: first })
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, first).length).toBe(1)
    scenario.pipes[0]?.release()

    const second = await newSession(scenario, scenario.layout.project, "overseer phase1 owner two")
    await promptAgent(scenario, second, delegationFor(fixtureCommand(scenario, 1), false))
    await waitForPipe(scenario, 1)
    await waitForNotice({ stream: scenario.stream, description: NOTICE_DESCRIPTION, sessionID: second })
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, first).length).toBe(1)
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, second).length).toBe(1)
    scenario.pipes[1]?.release()
  } finally {
    await scenario.close()
  }
}, 300_000)
