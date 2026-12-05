import { expect, test } from "vitest"
import {
  MILLISECONDS_PER_SECOND,
  NOTICE_DESCRIPTION,
  newSession,
  noticesOf,
  promptAgent,
  releasePipe,
  SCENARIO_DEFAULTS,
  type Scenario,
  startScenario,
  waitForArrival,
  waitForChild,
  waitForNotice,
  waitForShellStart,
} from "../fixtures"

const RELOAD_THRESHOLD_SECONDS = 6

function fixtureCommand(scenario: Scenario, index: number): string {
  const fixture = scenario.fixtures[index]
  if (!fixture) {
    throw new Error(`no fixture ${index}`)
  }
  return fixture.command
}

function delegationFor(command: string): string {
  return `Delegate once with the subagent tool, agent overseer-test-child, and this description: run this exact command with the shell tool and wait for it to finish, then report its output: ${command}. Never run the command yourself.`
}

test("a call open before the reload gets no notice while a call started after it warns", async () => {
  const scenario = await startScenario({
    ...SCENARIO_DEFAULTS,
    blockingCalls: 2,
    thresholdSeconds: RELOAD_THRESHOLD_SECONDS,
  })
  try {
    const before = await newSession(scenario, scenario.layout.project, "overseer phase1 reload before")
    await promptAgent(scenario, before, delegationFor(fixtureCommand(scenario, 0)))
    const oldChild = await waitForChild(scenario.stream, before)
    const oldStart = await waitForShellStart(scenario.stream, oldChild)
    await waitForArrival(scenario, 0)
    await scenario.server.client.location.reload()

    const after = await newSession(scenario, scenario.layout.project, "overseer phase1 reload after")
    await promptAgent(scenario, after, delegationFor(fixtureCommand(scenario, 1)))
    await waitForArrival(scenario, 1)
    const marker = await waitForNotice({ stream: scenario.stream, description: NOTICE_DESCRIPTION, sessionID: after })
    expect(marker.at).toBeGreaterThan(oldStart + RELOAD_THRESHOLD_SECONDS * MILLISECONDS_PER_SECOND)
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, before).length).toBe(0)
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, after).length).toBe(1)
    releasePipe(scenario, 0)
    await scenario.stream.waitFor(
      (event) => event.type === "session.step.ended" && event.data.sessionID === oldChild,
      "the step of the child that was blocked at the reload",
    )
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, before).length).toBe(0)
    const info = await scenario.server.client.server.info()
    expect(info.pid).toBe(scenario.server.pid)
    releasePipe(scenario, 1)
  } finally {
    await scenario.close()
  }
}, 300_000)
