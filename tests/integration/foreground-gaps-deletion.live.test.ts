import { expect, test } from "vitest"
import {
  delegationOf,
  firstEntryWhere,
  fixtureCommand,
  HAIKU_MODEL,
  MARGIN_MS,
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

const DELETION_THRESHOLD_SECONDS = 6

test("a parent deleted before the deadline: the deletions and the process kill reach the plugin before the deadline and no notice follows", async () => {
  const scenario = await startGapScenario({
    thresholdSeconds: DELETION_THRESHOLD_SECONDS,
    blockingCalls: 2,
    askedCommand: false,
    middleModel: HAIKU_MODEL,
  })
  try {
    const doomed = await newSession(scenario, scenario.layout.project, "overseer gaps deleted parent")
    await promptAgent(scenario, doomed, delegationOf(fixtureCommand(scenario, 0)))
    const child = await waitForChild(scenario.stream, doomed)
    const startedAt = await waitForShellStart(scenario.stream, child)
    const deadlineAt = startedAt + DELETION_THRESHOLD_SECONDS * MILLISECONDS_PER_SECOND
    await waitForArrival(scenario, 0)
    await scenario.server.client.session.remove({ sessionID: doomed })
    await scenario.stream.waitFor(
      (event) => event.type === "session.deleted" && event.data.sessionID === doomed,
      "deletion of the parent",
    )
    const deletion = firstEntryWhere(
      scenario.stream,
      (event) => event.type === "session.deleted" && event.data.sessionID === doomed,
      "deletion of the parent",
    )
    expect(deletion.at).toBeLessThan(deadlineAt - MARGIN_MS)
    const childDeletion = await scenario.stream.waitFor(
      (event) => event.type === "session.deleted" && event.data.sessionID === child,
      "deletion of the child that came with its parent",
    )
    expect(childDeletion.type).toBe("session.deleted")
    const exit = await scenario.stream.waitFor(
      (event) => event.type === "shell.exited" && event.data.status === "killed",
      "kill of the fixture process after the deletion",
    )
    expect(exit.type).toBe("shell.exited")
    const exitEntry = firstEntryWhere(scenario.stream, (event) => event.type === "shell.exited", "shell exit")
    const childDeletionEntry = firstEntryWhere(
      scenario.stream,
      (event) => event.type === "session.deleted" && event.data.sessionID === child,
      "deletion of the child",
    )
    expect(childDeletionEntry.at).toBeLessThan(deadlineAt - MARGIN_MS)
    expect(exitEntry.at).toBeLessThan(deadlineAt - MARGIN_MS)
    expect(deletion.index).toBeLessThan(exitEntry.index)

    const marker = await newSession(scenario, scenario.layout.project, "overseer gaps deletion marker")
    await promptAgent(scenario, marker, delegationOf(fixtureCommand(scenario, 1)))
    await waitForArrival(scenario, 1)
    const markerNotice = await waitForNotice({
      stream: scenario.stream,
      description: NOTICE_DESCRIPTION,
      sessionID: marker,
    })
    expect(markerNotice.at).toBeGreaterThan(deadlineAt)
    const markerEntry = firstEntryWhere(
      scenario.stream,
      (event) =>
        event.type === "session.inbox.enqueued" &&
        event.data.sessionID === marker &&
        event.data.item.type === "synthetic",
      "marker notice",
    )
    expect(deletion.index).toBeLessThan(markerEntry.index)
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, doomed).length).toBe(0)
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, child).length).toBe(0)
    expect(noticesOf(scenario.stream, NOTICE_DESCRIPTION, marker).length).toBe(1)
    releasePipe(scenario, 0)
    releasePipe(scenario, 1)
  } finally {
    await scenario.close()
  }
}, 300_000)
