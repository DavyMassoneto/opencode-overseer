import { type ReviewSession } from "#overseer/modules"
import { type PluginEvent } from "../types"
import {
  COMPACTION_ENDED_EVENT,
  INBOX_CANCELLED_EVENT,
  INBOX_DELIVERED_EVENT,
  INBOX_ENQUEUED_EVENT,
  MODEL_UPDATED_EVENT,
  SESSION_CREATED_EVENT,
  SESSION_DELETED_EVENT,
  STEP_ENDED_EVENT,
  STEP_FAILED_EVENT,
  TEXT_ENDED_EVENT,
  TOOL_CALLED_EVENT,
  TOOL_FAILED_EVENT,
  TOOL_INPUT_STARTED_EVENT,
  TOOL_SUCCESS_EVENT,
} from "./constants"
import { onCancelled, onDelivered, onEnqueued, onToolCalled, onToolFinished, onToolStart } from "./inbox"
import { type JudgeWiring, type MaybeSessionID, type ReviewInbox } from "./types"

export function consumeReviewEvent(
  session: ReviewSession,
  inbox: ReviewInbox,
  judge: JudgeWiring,
  event: PluginEvent,
  directory: string,
): void {
  if (event.type === MODEL_UPDATED_EVENT) {
    judge.modelUpdated()
  } else if (event.type === SESSION_CREATED_EVENT) {
    rememberChild(inbox, event, directory)
  } else if (event.type === SESSION_DELETED_EVENT) {
    forgetChild(session, inbox, event.data.sessionID)
  } else if (event.type === INBOX_ENQUEUED_EVENT) {
    onEnqueued(session, inbox, event)
  } else {
    onChildEvent(session, inbox, event)
  }
}

function sessionIDOf(event: PluginEvent): MaybeSessionID {
  if ("sessionID" in event.data) {
    const value = event.data.sessionID
    if (typeof value === "string") {
      return value
    }
  }
  return null
}

function rememberChild(inbox: ReviewInbox, event: PluginEvent, directory: string): void {
  if (event.type === SESSION_CREATED_EVENT) {
    const parentID = event.data.parentID
    if (typeof parentID === "string" && event.data.location.directory === directory) {
      inbox.children.add(event.data.sessionID)
    }
  }
}

function forgetChild(session: ReviewSession, inbox: ReviewInbox, sessionID: string): void {
  session.forget(sessionID)
  inbox.children.delete(sessionID)
  inbox.instructions.delete(sessionID)
  for (const key of [...inbox.tools.keys()]) {
    const tool = inbox.tools.get(key)
    if (tool && tool.sessionID === sessionID) {
      inbox.tools.delete(key)
    }
  }
}

function onChildEvent(session: ReviewSession, inbox: ReviewInbox, event: PluginEvent): void {
  const sessionID = sessionIDOf(event)
  if (sessionID && inbox.children.has(sessionID)) {
    applyChildEvent(session, inbox, event, sessionID)
  }
}

function applyChildEvent(session: ReviewSession, inbox: ReviewInbox, event: PluginEvent, sessionID: string): void {
  if (event.type === INBOX_DELIVERED_EVENT) {
    onDelivered(session, inbox, event)
  } else if (event.type === INBOX_CANCELLED_EVENT) {
    onCancelled(session, inbox, event)
  } else if (event.type === STEP_ENDED_EVENT) {
    onStepEnded(session, event, sessionID)
  } else if (event.type === STEP_FAILED_EVENT) {
    onStepFailed(session, event, sessionID)
  } else if (event.type === TEXT_ENDED_EVENT) {
    onTextEnded(session, event, sessionID)
  } else if (event.type === TOOL_INPUT_STARTED_EVENT) {
    onToolStart(inbox, event, sessionID)
  } else if (event.type === TOOL_CALLED_EVENT) {
    onToolCalled(inbox, event, sessionID)
  } else if (event.type === TOOL_SUCCESS_EVENT || event.type === TOOL_FAILED_EVENT) {
    onToolFinished(session, inbox, event, sessionID)
  } else if (event.type === COMPACTION_ENDED_EVENT) {
    session.observe({ childID: sessionID, event: { kind: "compaction-finished" } })
  }
}

function onStepEnded(session: ReviewSession, event: PluginEvent, sessionID: string): void {
  if (event.type === STEP_ENDED_EVENT) {
    const tokens = event.data.tokens
    session.observe({
      childID: sessionID,
      event: {
        kind: "step-ended",
        stepID: event.id,
        messageID: event.data.assistantMessageID,
        tokens: {
          input: tokens.input,
          output: tokens.output,
          cacheRead: tokens.cache.read,
          cacheWrite: tokens.cache.write,
        },
      },
    })
  }
}

function onStepFailed(session: ReviewSession, event: PluginEvent, sessionID: string): void {
  if (event.type === STEP_FAILED_EVENT) {
    session.observe({
      childID: sessionID,
      event: {
        kind: "step-failed",
        stepID: event.id,
        messageID: event.data.assistantMessageID,
        detail: event.data.error.message,
      },
    })
  }
}

function onTextEnded(session: ReviewSession, event: PluginEvent, sessionID: string): void {
  if (event.type === TEXT_ENDED_EVENT) {
    session.observe({
      childID: sessionID,
      event: { kind: "text-finished", messageID: event.data.assistantMessageID, text: event.data.text },
    })
  }
}
