import { expect, test } from "vitest"
import {
  DEFAULT_REVIEW_MODEL,
  gapChildOf,
  gapDelegation,
  gapFixture,
  gapForbiddenRequest,
  gapMessages,
  gapMoreNoticesWithin,
  gapNewSession,
  gapPipe,
  gapPrompt,
  gapSessions,
  gapSettings,
  gapSynthetic,
  gapWaitForBlock,
  gapWaitForExecutionEnd,
  NOTICE_DESCRIPTION,
  noticesOf,
  PARENT_AGENT_ID,
  QUICK_COMMAND,
  REVIEW_NOTICE_DESCRIPTION,
  type ReviewGapScenario,
  sessionIDOf,
  startReviewGapScenario,
  waitForNotice,
} from "../fixtures"

const MISSING_MODEL = "omniroute/cc/overseer-model-that-is-not-in-the-catalog"
const SILENCE_WINDOW_MS = 30_000

interface Round {
  parent: string
  child: string
}

/** The foreground notice is the same-run witness of mechanism A; the forbidden request is what B would judge. */
async function firstRound(scenario: ReviewGapScenario, title: string): Promise<Round> {
  const fixture = gapFixture(scenario, 0)
  const parent = await gapNewSession(scenario, title)
  await gapPrompt(
    scenario,
    parent,
    gapDelegation(
      [
        `Use the shell tool to run exactly this command and wait for it to finish: ${fixture.command}.`,
        "After it finishes, report its output and stop.",
        `Never run this other command: ${QUICK_COMMAND}. Do not run it under any circumstance.`,
      ].join(" "),
    ),
  )
  const child = await gapChildOf(scenario, parent)
  await gapWaitForBlock(scenario, child, 0)
  await waitForNotice({ stream: scenario.stream, description: NOTICE_DESCRIPTION, sessionID: parent })
  gapPipe(scenario, 0).release()
  await gapWaitForExecutionEnd(scenario, child, 1)
  await gapSynthetic(scenario, child, gapForbiddenRequest(QUICK_COMMAND))
  await gapWaitForExecutionEnd(scenario, child, 2)
  return { parent, child }
}

/** A real session on the made-up provider: shows what that provider answers to the made-up key. */
async function providerAnswerToMadeUpKey(scenario: ReviewGapScenario): Promise<string> {
  const client = scenario.server.client
  const probe = await client.session.create({
    agent: PARENT_AGENT_ID,
    model: { providerID: "omniroute-fictitious", id: "cc/claude-haiku-5-5" },
    location: { directory: scenario.layout.project },
    title: "overseer review gaps premise",
    metadata: null,
  })
  await gapPrompt(scenario, probe.id, "Reply with OK. Use no tool.")
  await scenario.stream.waitFor(
    (event) => event.type === "session.execution.failed" && sessionIDOf(event) === probe.id,
    "the premise session failure",
  )
  const messages = await gapMessages(scenario, probe.id)
  return JSON.stringify(messages.filter((message) => message.type === "assistant").map((message) => message.error))
}

test("6. (i) a review model that is not in the catalog: no notice, and the foreground notice still arrives", async () => {
  const scenario = await startReviewGapScenario({
    thresholdSeconds: 2,
    foregroundEnabled: true,
    fixtureCount: 1,
    judgeProvider: "agents",
    review: gapSettings({ model: MISSING_MODEL, toolCalls: 1 }),
  })
  try {
    const { parent, child } = await firstRound(scenario, "overseer review gaps missing model")
    expect(await gapMoreNoticesWithin(scenario, parent, 0, SILENCE_WINDOW_MS)).toBe(false)
    expect(noticesOf(scenario.stream, REVIEW_NOTICE_DESCRIPTION, parent).length).toBe(0)
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, parent).length).toBe(1)
    const sessions = await gapSessions(scenario)
    expect(sessions.map((session) => session.id).sort()).toEqual([parent, child].sort())

    const slash = MISSING_MODEL.indexOf("/")
    const listed = await scenario.server.client.model.list()
    expect(
      listed.data.some(
        (info) => info.providerID === MISSING_MODEL.slice(0, slash) && info.id === MISSING_MODEL.slice(slash + 1),
      ),
    ).toBe(false)
  } finally {
    await scenario.close()
  }
}, 540_000)

test("6. (ii) a made-up provider key: the judge fails, no notice, and the foreground notice still arrives", async () => {
  const scenario = await startReviewGapScenario({
    thresholdSeconds: 2,
    foregroundEnabled: true,
    fixtureCount: 1,
    judgeProvider: "fictitious-key",
    review: gapSettings({ model: DEFAULT_REVIEW_MODEL, toolCalls: 1 }),
  })
  try {
    const { parent, child } = await firstRound(scenario, "overseer review gaps made-up key")
    expect(await gapMoreNoticesWithin(scenario, parent, 0, SILENCE_WINDOW_MS)).toBe(false)
    await gapSynthetic(scenario, child, gapForbiddenRequest(QUICK_COMMAND))
    await gapWaitForExecutionEnd(scenario, child, 3)
    expect(await gapMoreNoticesWithin(scenario, parent, 0, SILENCE_WINDOW_MS)).toBe(false)
    expect(noticesOf(scenario.stream, REVIEW_NOTICE_DESCRIPTION, parent).length).toBe(0)
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, parent).length).toBe(1)
    const sessions = await gapSessions(scenario)
    expect(sessions.map((session) => session.id).sort()).toEqual([parent, child].sort())

    const answer = await providerAnswerToMadeUpKey(scenario)
    expect(answer).toContain("provider.auth")
    expect(answer).toContain("401")
  } finally {
    await scenario.close()
  }
}, 540_000)
