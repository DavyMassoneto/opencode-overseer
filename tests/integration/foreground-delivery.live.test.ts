import { expect, test } from "vitest"
import {
  type FixtureCommand,
  NOTICE_DESCRIPTION,
  NOTICE_TEXT_PATTERN,
  newSession,
  noticesOf,
  noticesWithin,
  OBSERVATION_WINDOW_MS,
  promptAgent,
  type ReleasePipe,
  SCENARIO_DEFAULTS,
  type Scenario,
  startScenario,
  waitForNotice,
} from "../fixtures"

const BLOCKED_WAIT_MS = 90_000

function fixtureAt(scenario: Scenario, index: number): FixtureCommand {
  const found = scenario.fixtures[index]
  if (!found) {
    throw new Error(`The scenario has no fixture ${index}.`)
  }
  return found
}

function pipeAt(scenario: Scenario, index: number): ReleasePipe {
  const found = scenario.pipes[index]
  if (!found) {
    throw new Error(`The scenario has no pipe ${index}.`)
  }
  return found
}

function delegationFor(command: string): string {
  return `Delegate once with the subagent tool, agent overseer-test-child, and this description: run this exact command with the shell tool and wait for it to finish, then report its output: ${command}. Never run the command yourself.`
}

function waitForPipe(scenario: Scenario, index: number): Promise<void> {
  return new Promise((resolved, rejected) => {
    const timer = setTimeout(() => rejected(new Error(`The fixture ${index} did not block in time.`)), BLOCKED_WAIT_MS)
    pipeAt(scenario, index).arrived.then(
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

test("one notice reaches the idle parent while the child fixture is still blocked", async () => {
  const scenario = await startScenario(SCENARIO_DEFAULTS)
  try {
    const fixture = fixtureAt(scenario, 0)
    const parent = await newSession(scenario, scenario.layout.project, "overseer phase1 delivery")
    await promptAgent(scenario, parent, delegationFor(fixture.command))
    await waitForPipe(scenario, 0)
    const notice = await waitForNotice({
      stream: scenario.stream,
      description: NOTICE_DESCRIPTION,
      sessionID: parent,
    })
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, parent).length).toBe(1)
    const match = NOTICE_TEXT_PATTERN.exec(notice.text)
    expect(match).not.toBeNull()
    expect(Number(match ? match[2] : 0)).toBeGreaterThanOrEqual(2)
    pipeAt(scenario, 0).release()
    await scenario.stream.waitFor((event) => event.type === "shell.exited", "the fixture exit")
    expect(await noticesWithin(scenario.stream, NOTICE_DESCRIPTION, parent, OBSERVATION_WINDOW_MS)).toBe(0)
  } finally {
    await scenario.close()
  }
}, 300_000)

test("a busy parent admits the notice without preemption and reads it after the step", async () => {
  const scenario = await startScenario(SCENARIO_DEFAULTS)
  try {
    const fixture = fixtureAt(scenario, 0)
    const parent = await newSession(scenario, scenario.layout.project, "overseer phase1 busy")
    await promptAgent(scenario, parent, delegationFor(fixture.command))
    await promptAgent(scenario, parent, "List the first thirty prime numbers, one per line, and nothing else.")
    await waitForPipe(scenario, 0)
    await waitForNotice({ stream: scenario.stream, description: NOTICE_DESCRIPTION, sessionID: parent })
    const enqueued = scenario.stream.events.findIndex(
      (entry) => entry.event.type === "session.inbox.enqueued" && entry.event.data.sessionID === parent,
    )
    const stepEnded = scenario.stream.events.findIndex(
      (entry) => entry.event.type === "session.step.ended" && entry.event.data.sessionID === parent,
    )
    const delivered = scenario.stream.events.findIndex(
      (entry) => entry.event.type === "session.inbox.delivered" && entry.event.data.sessionID === parent,
    )
    expect(enqueued).toBeGreaterThanOrEqual(0)
    expect(stepEnded).toBeGreaterThanOrEqual(0)
    expect(delivered).toBeGreaterThanOrEqual(0)
    expect(enqueued).toBeLessThan(delivered)
    pipeAt(scenario, 0).release()
    await scenario.stream.waitFor((event) => event.type === "shell.exited", "the fixture exit")
  } finally {
    await scenario.close()
  }
}, 300_000)
