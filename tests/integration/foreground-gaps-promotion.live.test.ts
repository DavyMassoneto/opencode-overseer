import { expect, test } from "vitest"
import {
  delegationOf,
  delegationWithTimeout,
  entriesWhere,
  firstEntryWhere,
  fixtureCommand,
  HAIKU_MODEL,
  isPromotion,
  MILLISECONDS_PER_SECOND,
  NOTICE_DESCRIPTION,
  newSession,
  noticesOf,
  PROMOTION_TIMEOUT_MS,
  promptAgent,
  releasePipe,
  startGapScenario,
  THRESHOLD_SECONDS,
  waitForArrival,
  waitForChild,
  waitForNotice,
  waitForShellStart,
} from "../fixtures"

test("a foreground shell promoted to background by its own timeout produces no notice", async () => {
  const scenario = await startGapScenario({
    thresholdSeconds: THRESHOLD_SECONDS,
    blockingCalls: 2,
    askedCommand: false,
    middleModel: HAIKU_MODEL,
  })
  try {
    const promoted = await newSession(scenario, scenario.layout.project, "overseer gaps promoted parent")
    await promptAgent(scenario, promoted, delegationWithTimeout(fixtureCommand(scenario, 0), PROMOTION_TIMEOUT_MS))
    const child = await waitForChild(scenario.stream, promoted)
    const startedAt = await waitForShellStart(scenario.stream, child)
    await waitForArrival(scenario, 0)
    await scenario.stream.waitFor((event) => isPromotion(event, child), "promotion of the child's shell")
    const promotion = firstEntryWhere(scenario.stream, (event) => isPromotion(event, child), "promotion")
    expect(promotion.at).toBeLessThan(startedAt + THRESHOLD_SECONDS * MILLISECONDS_PER_SECOND)

    const marker = await newSession(scenario, scenario.layout.project, "overseer gaps promotion marker")
    await promptAgent(scenario, marker, delegationOf(fixtureCommand(scenario, 1)))
    await waitForArrival(scenario, 1)
    const markerNotice = await waitForNotice({
      stream: scenario.stream,
      description: NOTICE_DESCRIPTION,
      sessionID: marker,
    })
    expect(markerNotice.at).toBeGreaterThan(startedAt + THRESHOLD_SECONDS * MILLISECONDS_PER_SECOND)
    expect(entriesWhere(scenario.stream, (event) => event.type === "shell.exited").length).toBe(0)
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, marker).length).toBe(1)
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, promoted).length).toBe(0)
    releasePipe(scenario, 0)
    releasePipe(scenario, 1)
  } finally {
    await scenario.close()
  }
}, 300_000)
