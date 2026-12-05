import { expect, test } from "vitest"
import {
  FAILING_COMMAND,
  NOTICE_DESCRIPTION,
  newSession,
  noticesOf,
  noticesWithin,
  OBSERVATION_WINDOW_MS,
  promptAgent,
  QUICK_COMMAND,
  SCENARIO_DEFAULTS,
  type Scenario,
  startScenario,
} from "../fixtures"

const BLOCKED_WAIT_MS = 90_000

function delegationFor(command: string, background: boolean): string {
  const mode = background ? " with background set to true" : ""
  return `Delegate once with the subagent tool, agent overseer-test-child, and this description: run this exact command with the shell tool${mode} and report what it printed: ${command}. Never run the command yourself.`
}

function waitForShellExit(scenario: Scenario): Promise<void> {
  return new Promise((resolved, rejected) => {
    const timer = setTimeout(() => rejected(new Error("No shell exit in time.")), BLOCKED_WAIT_MS)
    scenario.stream
      .waitFor((event) => event.type === "shell.exited", "shell exit")
      .then(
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

test("a quick shell, a failing shell and a background shell produce no notice", async () => {
  const scenario = await startScenario(SCENARIO_DEFAULTS)
  try {
    const quick = await newSession(scenario, scenario.layout.project, "overseer phase1 quick")
    await promptAgent(scenario, quick, delegationFor(QUICK_COMMAND, false))
    await waitForShellExit(scenario)
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, quick).length).toBe(0)

    const failing = await newSession(scenario, scenario.layout.project, "overseer phase1 failing")
    await promptAgent(scenario, failing, delegationFor(FAILING_COMMAND, false))
    await waitForShellExit(scenario)
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, failing).length).toBe(0)

    const backgroundScenario = await startScenario({ ...SCENARIO_DEFAULTS })
    try {
      const fixture = backgroundScenario.fixtures[0]
      if (!fixture) {
        throw new Error("no fixture")
      }
      const background = await newSession(backgroundScenario, backgroundScenario.layout.project, "overseer background")
      await promptAgent(backgroundScenario, background, delegationFor(fixture.command, true))
      await backgroundScenario.pipes[0]?.arrived
      await noticesWithin(backgroundScenario.stream, NOTICE_DESCRIPTION, background, OBSERVATION_WINDOW_MS)
      expect(noticesOf(backgroundScenario.stream, NOTICE_DESCRIPTION, background).length).toBe(0)
      backgroundScenario.pipes[0]?.release()
    } finally {
      await backgroundScenario.close()
    }
  } finally {
    await scenario.close()
  }
}, 300_000)
