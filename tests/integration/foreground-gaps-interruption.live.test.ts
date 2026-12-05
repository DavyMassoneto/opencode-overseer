import { expect, test } from "vitest"
import {
  delegationOf,
  firstEntryWhere,
  fixtureCommand,
  HAIKU_MODEL,
  MILLISECONDS_PER_SECOND,
  NOTICE_DESCRIPTION,
  newSession,
  noticesOf,
  promptAgent,
  releasePipe,
  startGapScenario,
  waitForArrival,
  waitForChild,
  waitForNotice,
  waitForShellStart,
} from "../fixtures"

const INTERRUPTION_THRESHOLD_SECONDS = 6

test("a child interrupted while its shell is blocked and before the threshold produces no notice", async () => {
  const scenario = await startGapScenario({
    thresholdSeconds: INTERRUPTION_THRESHOLD_SECONDS,
    blockingCalls: 2,
    askedCommand: false,
    middleModel: HAIKU_MODEL,
  })
  try {
    const interrupted = await newSession(scenario, scenario.layout.project, "overseer gaps interrupted parent")
    await promptAgent(scenario, interrupted, delegationOf(fixtureCommand(scenario, 0)))
    const child = await waitForChild(scenario.stream, interrupted)
    const startedAt = await waitForShellStart(scenario.stream, child)
    await waitForArrival(scenario, 0)
    const response = await scenario.server.client.session.interrupt({ sessionID: child })
    expect(response.interrupted).toBe(true)
    await scenario.stream.waitFor(
      (event) => event.type === "session.execution.interrupted" && event.data.sessionID === child,
      "interruption of the child",
    )
    const interruption = firstEntryWhere(
      scenario.stream,
      (event) => event.type === "session.execution.interrupted" && event.data.sessionID === child,
      "interruption",
    )
    expect(interruption.at).toBeLessThan(startedAt + INTERRUPTION_THRESHOLD_SECONDS * MILLISECONDS_PER_SECOND)

    const marker = await newSession(scenario, scenario.layout.project, "overseer gaps interruption marker")
    await promptAgent(scenario, marker, delegationOf(fixtureCommand(scenario, 1)))
    await waitForArrival(scenario, 1)
    const markerNotice = await waitForNotice({
      stream: scenario.stream,
      description: NOTICE_DESCRIPTION,
      sessionID: marker,
    })
    expect(markerNotice.at).toBeGreaterThan(startedAt + INTERRUPTION_THRESHOLD_SECONDS * MILLISECONDS_PER_SECOND)
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, marker).length).toBe(1)
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, interrupted).length).toBe(0)
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, child).length).toBe(0)
    releasePipe(scenario, 0)
    releasePipe(scenario, 1)
  } finally {
    await scenario.close()
  }
}, 300_000)
