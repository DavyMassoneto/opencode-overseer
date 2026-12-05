import { type OpenCodeEvent } from "@opencode/client"
import { type EventStream } from "../opencode"
import { DEFAULT_THRESHOLD_SECONDS } from "./constants"
import { type NoticeEvent, type StreamNoticeOptions } from "./types"

export * from "./constants"
export * from "./scenario"
export * from "./types"

export const SCENARIO_DEFAULTS = {
  thresholdSeconds: DEFAULT_THRESHOLD_SECONDS,
  enabled: true,
  childMayDelegate: false,
  blockingCalls: 1,
}

export function noticesOf(stream: EventStream, description: string, sessionID: string): ReadonlyArray<NoticeEvent> {
  const notices: Array<NoticeEvent> = []
  for (const entry of stream.events) {
    const event = entry.event
    if (event.type !== "session.inbox.enqueued") {
      continue
    }
    if (event.data.sessionID !== sessionID || event.data.item.type !== "synthetic") {
      continue
    }
    if (event.data.item.payload.description !== description) {
      continue
    }
    notices.push({ sessionID, at: entry.at, text: event.data.item.payload.text })
  }
  return notices
}

export function waitForNotice(options: StreamNoticeOptions): Promise<NoticeEvent> {
  return options.stream
    .waitFor((event) => {
      if (event.type !== "session.inbox.enqueued") {
        return false
      }
      if (event.data.sessionID !== options.sessionID || event.data.item.type !== "synthetic") {
        return false
      }
      return event.data.item.payload.description === options.description
    }, "notice of the overseer")
    .then((event) => {
      const text =
        event.type === "session.inbox.enqueued" && event.data.item.type === "synthetic"
          ? event.data.item.payload.text
          : ""
      return { sessionID: options.sessionID, at: Date.now(), text }
    })
}

export function settleWithin(promise: Promise<OpenCodeEvent>, timeoutMs: number): Promise<boolean> {
  return new Promise((resolved) => {
    const timer = setTimeout(() => resolved(false), timeoutMs)
    promise.then(
      () => {
        clearTimeout(timer)
        resolved(true)
      },
      () => {
        clearTimeout(timer)
        resolved(false)
      },
    )
  })
}

export async function noticesWithin(
  stream: EventStream,
  description: string,
  sessionID: string,
  windowMs: number,
): Promise<number> {
  const beforeCount = noticesOf(stream, description, sessionID).length
  await settleWithin(
    stream.waitFor(
      (event) => event.type === "session.inbox.enqueued" && event.data.sessionID === sessionID,
      "further notice",
    ),
    windowMs,
  )
  return noticesOf(stream, description, sessionID).length - beforeCount
}
