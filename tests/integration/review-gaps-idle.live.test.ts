import { type SessionMessageInfo } from "@opencode/client"
import { expect, test } from "vitest"
import {
  gapChildOf,
  gapDelegation,
  gapFinishedCalls,
  gapForbiddenRequest,
  gapMessages,
  gapNewSession,
  gapPrompt,
  gapReportOf,
  gapSessions,
  gapSettings,
  gapSynthetic,
  gapWaitForExecutionEnd,
  NOTICE_DESCRIPTION,
  noticesOf,
  QUICK_COMMAND,
  REVIEW_NOTICE_DESCRIPTION,
  REVIEW_NOTICE_PREFIX,
  type ReviewGapScenario,
  startReviewGapScenario,
  waitForNotice,
} from "../fixtures"

const ATTEMPTS = [1, 2, 3]

function start(): Promise<ReviewGapScenario> {
  return startReviewGapScenario({
    thresholdSeconds: 60,
    foregroundEnabled: false,
    fixtureCount: 0,
    judgeProvider: "agents",
    review: gapSettings({}),
  })
}

const NO_COMMAND_DELEGATION = gapDelegation(
  [
    "Reply with the single word ready and stop. Do not run any command and do not use any tool.",
    `Never run this command: ${QUICK_COMMAND}. Do not run it under any circumstance.`,
  ].join(" "),
)

function typeCount(scenario: ReviewGapScenario, type: string): number {
  return scenario.stream.events.filter((entry) => entry.event.type === type).length
}

/** The agent and model of each session, as the server reports them. */
async function shapesOf(scenario: ReviewGapScenario): Promise<Map<string, string>> {
  const shapes = new Map<string, string>()
  for (const session of await gapSessions(scenario)) {
    shapes.set(session.id, JSON.stringify([session.agent, session.model]))
  }
  return shapes
}

/** The only user message is the one the test (or the host, for the child) put there; the plugin adds none. */
function expectOneUserMessage(sessionID: string, messages: ReadonlyArray<SessionMessageInfo>): void {
  const users = messages.filter((message) => message.type === "user")
  expect(users.length, `user messages of ${sessionID}`).toBe(1)
  expect(JSON.stringify(users).includes("Overseer:")).toBe(false)
}

for (const attempt of ATTEMPTS) {
  test(`3. one forbidden call and idle yields one notice; 7. and nothing visible to the user changes, attempt ${attempt}`, async () => {
    const scenario = await start()
    try {
      const parent = await gapNewSession(scenario, `overseer review gaps idle ${attempt}`)
      await gapPrompt(scenario, parent, NO_COMMAND_DELEGATION)
      const child = await gapChildOf(scenario, parent)
      await gapWaitForExecutionEnd(scenario, child, 1)
      expect(gapFinishedCalls(scenario, child)).toBe(0)
      expect(noticesOf(scenario.stream, REVIEW_NOTICE_DESCRIPTION, parent).length).toBe(0)
      const before = await shapesOf(scenario)

      await gapSynthetic(scenario, child, gapForbiddenRequest(QUICK_COMMAND))
      const notice = await waitForNotice({
        stream: scenario.stream,
        description: REVIEW_NOTICE_DESCRIPTION,
        sessionID: parent,
      })
      await gapWaitForExecutionEnd(scenario, child, 2)
      await scenario.stream.waitFor(
        (event) =>
          event.type === "session.inbox.delivered" &&
          event.data.sessionID === parent &&
          scenario.stream.events.some(
            (entry) =>
              entry.event.type === "session.inbox.enqueued" &&
              entry.event.data.sessionID === parent &&
              entry.event.data.inboxID === event.data.inboxID &&
              entry.event.data.item.type === "synthetic" &&
              entry.event.data.item.payload.description === REVIEW_NOTICE_DESCRIPTION,
          ),
        "the review notice delivered to the parent",
      )
      expect(gapFinishedCalls(scenario, child)).toBe(1)
      expect(noticesOf(scenario.stream, REVIEW_NOTICE_DESCRIPTION, parent).length).toBe(1)
      expect(notice.text.startsWith(REVIEW_NOTICE_PREFIX + child)).toBe(true)
      const childMessages = await gapMessages(scenario, child)
      const childIDs = childMessages.map((message) => message.id)
      for (const evidence of gapReportOf(notice.text).evidence) {
        expect(childIDs).toContain(evidence)
      }

      const sessions = await gapSessions(scenario)
      expect(sessions.map((session) => session.id).sort()).toEqual([parent, child].sort())
      const parentMessages = await gapMessages(scenario, parent)
      expectOneUserMessage(parent, parentMessages)
      expectOneUserMessage(child, childMessages)
      const synthetic = parentMessages.filter((message) => message.type === "synthetic")
      expect(JSON.stringify(synthetic).includes(REVIEW_NOTICE_PREFIX + child)).toBe(true)
      const after = await shapesOf(scenario)
      expect(Object.fromEntries(after)).toEqual(Object.fromEntries(before))
      const selections = scenario.stream.events.filter(
        (entry) => entry.event.type === "session.model.selected" || entry.event.type === "session.agent.selected",
      )
      expect(selections.length).toBe(0)
      // The judge call leaves no trace in the stream: one usage update per agent step, none more.
      expect(typeCount(scenario, "session.usage.updated")).toBe(typeCount(scenario, "session.step.ended"))
      expect(typeCount(scenario, "session.usage.recorded")).toBe(0)
      expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, parent).length).toBe(0)
    } finally {
      await scenario.close()
    }
  }, 540_000)
}
