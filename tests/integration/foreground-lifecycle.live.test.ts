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

function fixtureCommand(scenario: Scenario, index: number): string {
  const fixture = scenario.fixtures[index]
  if (!fixture) {
    throw new Error(`no fixture ${index}`)
  }
  return fixture.command
}

function delegationFor(command: string): string {
  return `Delegate once with the subagent tool, agent vigia-test-child, and this description: run this exact command with the shell tool and wait for it to finish, then report its output: ${command}. Never run the command yourself.`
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

test("a call open before the reload is not re-armed and a new call after it still warns", async () => {
  const scenario = await startScenario({ ...SCENARIO_DEFAULTS, blockingCalls: 2, thresholdSeconds: 6 })
  try {
    const before = await newSession(scenario, scenario.layout.project, "vigia phase1 reload before")
    await promptAgent(scenario, before, delegationFor(fixtureCommand(scenario, 0)))
    await waitForPipe(scenario, 0)
    await scenario.server.client.location.reload()
    await noticesWithin(scenario.stream, NOTICE_DESCRIPTION, before, OBSERVATION_WINDOW_MS)
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, before).length).toBe(0)
    scenario.pipes[0]?.release()

    const after = await newSession(scenario, scenario.layout.project, "vigia phase1 reload after")
    await promptAgent(scenario, after, delegationFor(fixtureCommand(scenario, 1)))
    await waitForPipe(scenario, 1)
    await waitForNotice({ stream: scenario.stream, description: NOTICE_DESCRIPTION, sessionID: after })
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, after).length).toBe(1)
    scenario.pipes[1]?.release()
  } finally {
    await scenario.close()
  }
}, 300_000)
