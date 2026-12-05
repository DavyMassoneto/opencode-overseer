import { Option, Schema } from "effect"
import { type ReviewSession } from "#overseer/modules"
import { type PluginEvent } from "../types"
import {
  AUTOMATION_KEY,
  CALL_KEY_SEPARATOR,
  EMPTY_TEXT,
  FOREGROUND_NOTICE_KIND,
  INBOX_CANCELLED_EVENT,
  INBOX_DELIVERED_EVENT,
  INBOX_ENQUEUED_EVENT,
  ITEM_SYNTHETIC,
  ITEM_USER,
  METADATA_KIND_KEY,
  TEXT_CONTENT_TYPE,
  TOOL_CALLED_EVENT,
  TOOL_FAILED_EVENT,
  TOOL_INPUT_EMPTY,
  TOOL_INPUT_STARTED_EVENT,
  TOOL_NAME_UNKNOWN,
  TOOL_STATUS_COMPLETED,
  TOOL_STATUS_FAILED,
  TOOL_SUCCESS_EVENT,
} from "./constants"
import { AUTOMATION_METADATA, ENQUEUED_ITEM } from "./schemas"
import {
  type InboxSourceName,
  type PendingText,
  type PendingTool,
  type ReviewInbox,
  type ToolContentLike,
} from "./types"

export function initialInbox(): ReviewInbox {
  return {
    children: new Set<string>(),
    texts: new Map<string, PendingText>(),
    tools: new Map<string, PendingTool>(),
    instructions: new Map<string, string>(),
  }
}

export function onEnqueued(session: ReviewSession, inbox: ReviewInbox, event: PluginEvent): void {
  if (event.type === INBOX_ENQUEUED_EVENT) {
    const decoded = Schema.decodeUnknownOption(ENQUEUED_ITEM)(event.data.item)
    if (Option.isSome(decoded)) {
      if (decoded.value.type === ITEM_USER) {
        onUserEnqueued(session, inbox, event.data.sessionID, event.data.inboxID, decoded.value)
      } else if (decoded.value.type === ITEM_SYNTHETIC) {
        onForegroundNotice(session, inbox, decoded.value)
      }
    }
  }
}

function onUserEnqueued(
  session: ReviewSession,
  inbox: ReviewInbox,
  sessionID: string,
  inboxID: string,
  item: Schema.Schema.Type<typeof ENQUEUED_ITEM>,
): void {
  if (inbox.children.has(sessionID)) {
    const pending: PendingText = { source: sourceOf(item.payload.metadata), text: item.payload.text }
    inbox.texts.set(inboxID, pending)
    session.observe({ childID: sessionID, event: { kind: "inbox-enqueued", inboxID, ...pending } })
  }
}

function sourceOf(metadata: Schema.Schema.Type<typeof ENQUEUED_ITEM>["payload"]["metadata"]): InboxSourceName {
  const decoded = Schema.decodeUnknownOption(AUTOMATION_METADATA)(metadata)
  if (Option.isSome(decoded) && typeof decoded.value[AUTOMATION_KEY] === "string") {
    return "automation"
  }
  return "user"
}

function onForegroundNotice(
  session: ReviewSession,
  inbox: ReviewInbox,
  item: Schema.Schema.Type<typeof ENQUEUED_ITEM>,
): void {
  const metadata = item.payload.metadata
  if (metadata && metadata[METADATA_KIND_KEY] === FOREGROUND_NOTICE_KIND) {
    const childID = metadata.childID
    const messageID = metadata.messageID
    const callID = metadata.callID
    if (typeof childID === "string" && typeof messageID === "string" && typeof callID === "string") {
      if (inbox.children.has(childID)) {
        session.observe({
          childID,
          event: { kind: "foreground-recorded", messageID, callID, text: item.payload.text },
        })
      }
    }
  }
}

export function onDelivered(session: ReviewSession, inbox: ReviewInbox, event: PluginEvent): void {
  if (event.type === INBOX_DELIVERED_EVENT) {
    const inboxID = event.data.inboxID
    inbox.texts.delete(inboxID)
    session.observe({ childID: event.data.sessionID, event: { kind: "inbox-delivered", inboxID, messageID: inboxID } })
  }
}

export function onCancelled(session: ReviewSession, inbox: ReviewInbox, event: PluginEvent): void {
  if (event.type === INBOX_CANCELLED_EVENT) {
    inbox.texts.delete(event.data.inboxID)
    session.observe({
      childID: event.data.sessionID,
      event: { kind: "inbox-cancelled", inboxID: event.data.inboxID },
    })
  }
}

function toolKey(messageID: string, callID: string): string {
  return `${messageID}${CALL_KEY_SEPARATOR}${callID}`
}

export function onToolStart(inbox: ReviewInbox, event: PluginEvent, sessionID: string): void {
  if (event.type === TOOL_INPUT_STARTED_EVENT) {
    const messageID = event.data.assistantMessageID
    const pending: PendingTool = { sessionID, messageID, tool: event.data.name, input: TOOL_INPUT_EMPTY }
    inbox.tools.set(toolKey(messageID, event.data.id), pending)
  }
}

export function onToolCalled(inbox: ReviewInbox, event: PluginEvent, sessionID: string): void {
  if (event.type === TOOL_CALLED_EVENT) {
    const messageID = event.data.assistantMessageID
    const key = toolKey(messageID, event.data.id)
    const found = inbox.tools.get(key)
    const pending: PendingTool = found
      ? { ...found, input: JSON.stringify(event.data.input) }
      : { sessionID, messageID, tool: TOOL_NAME_UNKNOWN, input: JSON.stringify(event.data.input) }
    inbox.tools.set(key, pending)
  }
}

export function onToolFinished(
  session: ReviewSession,
  inbox: ReviewInbox,
  event: PluginEvent,
  sessionID: string,
): void {
  if (event.type === TOOL_SUCCESS_EVENT || event.type === TOOL_FAILED_EVENT) {
    const messageID = event.data.assistantMessageID
    const key = toolKey(messageID, event.data.id)
    const found = inbox.tools.get(key)
    inbox.tools.delete(key)
    const status = event.type === TOOL_SUCCESS_EVENT ? TOOL_STATUS_COMPLETED : TOOL_STATUS_FAILED
    const output = event.type === TOOL_SUCCESS_EVENT ? textOf(event.data.content) : failedText(event)
    session.observe({
      childID: sessionID,
      event: {
        kind: "tool-finished",
        messageID,
        callID: event.data.id,
        tool: found ? found.tool : TOOL_NAME_UNKNOWN,
        input: found ? found.input : TOOL_INPUT_EMPTY,
        status,
        output,
      },
    })
  }
}

function textOf(content: ReadonlyArray<ToolContentLike>): string {
  let text = EMPTY_TEXT
  for (const item of content) {
    if (item.type === TEXT_CONTENT_TYPE && typeof item.text === "string") {
      text += item.text
    }
  }
  return text
}

function failedText(event: PluginEvent): string {
  if (event.type === TOOL_FAILED_EVENT) {
    const content = event.data.content
    if (content) {
      return textOf(content)
    }
    return event.data.error.message
  }
  return EMPTY_TEXT
}

export function idleOf(session: ReviewSession, inbox: ReviewInbox, sessionID: string): void {
  if (inbox.children.has(sessionID)) {
    session.observe({ childID: sessionID, event: { kind: "idle" } })
  }
}
