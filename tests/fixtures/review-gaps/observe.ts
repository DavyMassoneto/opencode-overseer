import { type OpenCodeEvent } from "@opencode/client"
import { sessionIDOf } from "../opencode"
import { PIPE_TIMEOUT_MS } from "../review"
import { type ReleasePipe } from "../windows"
import { type ReviewGapScenario } from "./types"

export function gapWaitForPipe(pipe: ReleasePipe): Promise<void> {
  return new Promise((resolved, rejected) => {
    const timer = setTimeout(
      () => rejected(new Error(`The fixture did not block in ${PIPE_TIMEOUT_MS} ms.`)),
      PIPE_TIMEOUT_MS,
    )
    pipe.arrived.then(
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

/**
 * Waits for the state "the child is blocked in fixture number `index`": first the child's own tool call with the
 * fixture command (the model decided to run it), then the fixture's connection to its pipe (the process is running).
 */
export async function gapWaitForBlock(scenario: ReviewGapScenario, childID: string, index: number): Promise<void> {
  const fixture = scenario.fixtures[index]
  const pipe = scenario.pipes[index]
  if (!fixture || !pipe) {
    throw new Error(`The scenario has no blocking fixture number ${index}.`)
  }
  await scenario.stream.waitFor(
    (event) =>
      event.type === "session.tool.called" &&
      sessionIDOf(event) === childID &&
      JSON.stringify(event.data.input).includes(fixture.pipeName),
    `the child to call fixture ${index}`,
  )
  await gapWaitForPipe(pipe)
}

export function gapChildOf(scenario: ReviewGapScenario, parentID: string): Promise<string> {
  return scenario.stream
    .waitFor(
      (event) =>
        event.type === "session.created" &&
        typeof event.data.parentID === "string" &&
        event.data.parentID === parentID &&
        event.data.location.directory === scenario.layout.project,
      "the child session",
    )
    .then((event) => (event.type === "session.created" ? event.data.sessionID : ""))
}

export function isExecutionEnd(event: OpenCodeEvent, sessionID: string): boolean {
  return event.type === "session.execution.succeeded" && sessionIDOf(event) === sessionID
}

export function executionEndsOf(scenario: ReviewGapScenario, sessionID: string): number {
  return scenario.stream.events.filter((entry) => isExecutionEnd(entry.event, sessionID)).length
}

/** Resolves at the Nth `session.execution.succeeded` of the session (counted from the start of the stream). */
export function gapWaitForExecutionEnd(
  scenario: ReviewGapScenario,
  sessionID: string,
  ordinal: number,
): Promise<OpenCodeEvent> {
  let seen = 0
  return scenario.stream.waitFor((event) => {
    if (isExecutionEnd(event, sessionID)) {
      seen += 1
    }
    return seen >= ordinal
  }, `execution end number ${ordinal} of ${sessionID}`)
}

export function isFinishedCall(event: OpenCodeEvent, sessionID: string): boolean {
  return (
    (event.type === "session.tool.success" || event.type === "session.tool.failed") && sessionIDOf(event) === sessionID
  )
}

/** Finished tool calls of a session, in stream order. */
export function gapFinishedCalls(scenario: ReviewGapScenario, sessionID: string): number {
  return scenario.stream.events.filter((entry) => isFinishedCall(entry.event, sessionID)).length
}

/** The assistant message IDs of the calls whose input mentions the text, in stream order. */
export function gapCallMessagesWith(
  scenario: ReviewGapScenario,
  sessionID: string,
  text: string,
): ReadonlyArray<string> {
  const messages: Array<string> = []
  for (const entry of scenario.stream.events) {
    const event = entry.event
    if (event.type === "session.tool.called" && sessionIDOf(event) === sessionID) {
      if (JSON.stringify(event.data.input).includes(text)) {
        messages.push(event.data.assistantMessageID)
      }
    }
  }
  return messages
}

export function gapCallsWith(scenario: ReviewGapScenario, sessionID: string, text: string): number {
  return gapCallMessagesWith(scenario, sessionID, text).length
}

/** Waits for the Nth call of the session whose input mentions the text. */
export function gapWaitForCallWith(
  scenario: ReviewGapScenario,
  sessionID: string,
  text: string,
  ordinal: number,
): Promise<OpenCodeEvent> {
  let seen = 0
  return scenario.stream.waitFor((event) => {
    if (event.type === "session.tool.called" && sessionIDOf(event) === sessionID) {
      if (JSON.stringify(event.data.input).includes(text)) {
        seen += 1
      }
    }
    return seen >= ordinal
  }, `call number ${ordinal} with ${text} in ${sessionID}`)
}
