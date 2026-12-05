import { expect, test } from "vitest"
import {
  fixtureCommand,
  HAIKU_MODEL,
  NOTICE_DESCRIPTION,
  NOTICE_TEXT_PATTERN,
  newSession,
  noticesOf,
  noticesWithin,
  OBSERVATION_WINDOW_MS,
  promptAgent,
  releasePipe,
  startGapScenario,
  THRESHOLD_SECONDS,
  twoLevelDelegation,
  waitForArrival,
  waitForChild,
  waitForNotice,
} from "../fixtures"

const MIDDLE_MODEL = HAIKU_MODEL

test("a grandchild blocked in a foreground shell is announced once, to the middle session and not to the root", async () => {
  const scenario = await startGapScenario({
    thresholdSeconds: THRESHOLD_SECONDS,
    blockingCalls: 1,
    askedCommand: false,
    middleModel: MIDDLE_MODEL,
  })
  try {
    const root = await newSession(scenario, scenario.layout.project, "overseer gaps two levels root")
    await promptAgent(scenario, root, twoLevelDelegation(fixtureCommand(scenario, 0)))
    const middle = await waitForChild(scenario.stream, root)
    const grandchild = await waitForChild(scenario.stream, middle)
    await waitForArrival(scenario, 0)
    const notice = await waitForNotice({ stream: scenario.stream, description: NOTICE_DESCRIPTION, sessionID: middle })
    const parsed = NOTICE_TEXT_PATTERN.exec(notice.text)
    expect(parsed ? parsed[1] : "").toBe(grandchild)
    expect(await noticesWithin(scenario.stream, NOTICE_DESCRIPTION, root, OBSERVATION_WINDOW_MS)).toBe(0)
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, root).length).toBe(0)
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, middle).length).toBe(1)
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, grandchild).length).toBe(0)
    releasePipe(scenario, 0)
  } finally {
    await scenario.close()
  }
}, 300_000)
