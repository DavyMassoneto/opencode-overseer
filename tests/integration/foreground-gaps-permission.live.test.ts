import { expect, test } from "vitest"
import {
  delegationOf,
  entriesWhere,
  firstEntryWhere,
  fixtureCommand,
  HAIKU_MODEL,
  isPromotion,
  MILLISECONDS_PER_SECOND,
  NOTICE_DESCRIPTION,
  newSession,
  noticesOf,
  noticesWithin,
  OBSERVATION_WINDOW_MS,
  promptAgent,
  releasePipe,
  startGapScenario,
  THRESHOLD_SECONDS,
  waitForArrival,
  waitForChild,
  waitForNotice,
} from "../fixtures"

test("a shell call that waited for a permission longer than the threshold and then ran briefly produces no notice", async () => {
  const scenario = await startGapScenario({
    thresholdSeconds: THRESHOLD_SECONDS,
    blockingCalls: 1,
    askedCommand: true,
    middleModel: HAIKU_MODEL,
  })
  try {
    const asking = await newSession(scenario, scenario.layout.project, "overseer gaps permission parent")
    await promptAgent(scenario, asking, delegationOf(scenario.askedCommand))
    const child = await waitForChild(scenario.stream, asking)
    const asked = await scenario.stream.waitFor(
      (event) => event.type === "permission.asked" && event.data.sessionID === child,
      "permission asked by the child",
    )
    if (asked.type !== "permission.asked") {
      throw new Error("The awaited event is not a permission request.")
    }
    expect(asked.data.action).toBe("shell")
    const askedEntry = firstEntryWhere(
      scenario.stream,
      (event) => event.type === "permission.asked" && event.data.sessionID === child,
      "permission request",
    )
    const startedBefore = entriesWhere(
      scenario.stream,
      (event) => event.type === "session.tool.progress" && event.data.sessionID === child,
    )
    expect(startedBefore.length).toBe(0)

    const marker = await newSession(scenario, scenario.layout.project, "overseer gaps permission marker")
    await promptAgent(scenario, marker, delegationOf(fixtureCommand(scenario, 0)))
    await waitForArrival(scenario, 0)
    const markerNotice = await waitForNotice({
      stream: scenario.stream,
      description: NOTICE_DESCRIPTION,
      sessionID: marker,
    })
    expect(markerNotice.at).toBeGreaterThan(askedEntry.at + THRESHOLD_SECONDS * MILLISECONDS_PER_SECOND)
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, asking).length).toBe(0)

    await scenario.server.client.permission.reply({
      sessionID: child,
      requestID: asked.data.id,
      decision: "once",
    })
    await scenario.stream.waitFor(
      (event) => event.type === "session.tool.success" && event.data.sessionID === child,
      "success of the approved shell call",
    )
    expect(entriesWhere(scenario.stream, (event) => isPromotion(event, child)).length).toBe(0)
    await scenario.stream.waitFor((event) => event.type === "shell.exited", "exit of the approved shell process")
    expect(await noticesWithin(scenario.stream, NOTICE_DESCRIPTION, asking, OBSERVATION_WINDOW_MS)).toBe(0)
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, asking).length).toBe(0)
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, marker).length).toBe(1)
    releasePipe(scenario, 0)
  } finally {
    await scenario.close()
  }
}, 300_000)
