import { noticesOf, settleWithin } from "../foreground"
import { sessionIDOf } from "../opencode"
import { REVIEW_NOTICE_DESCRIPTION } from "../review"
import { isExecutionEnd, isFinishedCall } from "./observe"
import { type ReviewGapScenario } from "./types"

/**
 * The windows the README rules close for one child, replayed from the event stream: a step that ends with at least
 * `toolCalls` finished calls since the last cut closes one, and so does the end of the execution (idle) when at least
 * one finished call is not yet in a window. Work-token cuts are not modelled: callers keep `workTokens` out of reach.
 */
export function gapExpectedWindows(scenario: ReviewGapScenario, sessionID: string, toolCalls: number): number {
  let calls = 0
  let windows = 0
  for (const entry of scenario.stream.events) {
    const event = entry.event
    if (sessionIDOf(event) !== sessionID) {
      continue
    }
    if (isFinishedCall(event, sessionID)) {
      calls += 1
    } else if (event.type === "session.step.ended" && calls >= toolCalls) {
      windows += 1
      calls = 0
    } else if (isExecutionEnd(event, sessionID) && calls >= 1) {
      windows += 1
      calls = 0
    }
  }
  return windows
}

/** Resolves true when more review notices than `known` reach the parent within the time, false otherwise. */
export function gapMoreNoticesWithin(
  scenario: ReviewGapScenario,
  parentID: string,
  known: number,
  timeoutMs: number,
): Promise<boolean> {
  return settleWithin(
    scenario.stream.waitFor(
      (event) =>
        event.type === "session.inbox.enqueued" &&
        event.data.sessionID === parentID &&
        event.data.item.type === "synthetic" &&
        event.data.item.payload.description === REVIEW_NOTICE_DESCRIPTION &&
        noticesOf(scenario.stream, REVIEW_NOTICE_DESCRIPTION, parentID).length > known,
      "a further review notice",
    ),
    timeoutMs,
  )
}
