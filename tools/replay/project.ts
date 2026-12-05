import {
  type ClosedWindow,
  initialWorkState,
  type ReviewEvent,
  type ReviewWorkState,
  reduceWork,
  type WorkThresholds,
} from "#overseer/modules/review/public"
import {
  COMPACTION_COMPLETED,
  FINISH_CONTENT_FILTER,
  FINISH_ERROR,
  FINISH_STOP,
  FINISH_TOOL_CALLS,
  KIND_COMPACTION_FINISHED,
  KIND_IDLE,
  KIND_INBOX_DELIVERED,
  KIND_INBOX_ENQUEUED,
  KIND_STEP_ENDED,
  KIND_STEP_FAILED,
  KIND_TEXT_FINISHED,
  KIND_TOOL_FINISHED,
  MESSAGE_ASSISTANT,
  MESSAGE_COMPACTION,
  MESSAGE_IDLE,
  MESSAGE_SYNTHETIC,
  MESSAGE_USER,
  ONE,
  PART_TEXT,
  PART_TOOL,
  SOURCE_USER,
  TOOL_COMPLETED,
  TOOL_ERROR,
  ZERO,
} from "./constants"
import {
  type MaybeReviewEvent,
  type MaybeTokens,
  type ProjectedChild,
  type ProjectionTally,
  type StoredChild,
  type StoredMessage,
  type StoredPart,
} from "./types"

export function projectChild(child: StoredChild, cutoff: number): ProjectedChild {
  const events: Array<ReviewEvent> = []
  const tally = emptyTally()
  for (const message of child.messages) {
    tally.messages += ONE
    tally.parts += message.parts.length
    if (message.createdAt > cutoff) {
      tally.messagesAfterCutoff += ONE
      tally.partsAfterCutoff += message.parts.length
    } else {
      collectMessage(message, cutoff, tally, events)
    }
  }
  return { childID: child.child.id, parentID: child.child.parentID, events, tally }
}

export function collectWindows(
  events: ReadonlyArray<ReviewEvent>,
  thresholds: WorkThresholds,
): ReadonlyArray<ClosedWindow> {
  const windows: Array<ClosedWindow> = []
  let state: ReviewWorkState = initialWorkState(thresholds)
  for (const event of events) {
    const next = reduceWork(state, event)
    if (next.windows !== state.windows && next.windows.length > ZERO) {
      const closed = next.windows[next.windows.length - ONE]
      if (closed) {
        windows.push(closed)
      }
    }
    state = next
  }
  return windows
}

function collectMessage(
  message: StoredMessage,
  cutoff: number,
  tally: ProjectionTally,
  events: Array<ReviewEvent>,
): void {
  if (message.type === MESSAGE_USER) {
    tally.projectedMessages += ONE
    events.push({ kind: KIND_INBOX_ENQUEUED, inboxID: message.id, source: SOURCE_USER, text: message.text })
    events.push({ kind: KIND_INBOX_DELIVERED, inboxID: message.id, messageID: message.id })
  } else if (message.type === MESSAGE_ASSISTANT) {
    tally.projectedMessages += ONE
    collectAssistant(message, cutoff, tally, events)
  } else if (message.type === MESSAGE_COMPACTION) {
    tally.projectedMessages += ONE
    if (message.status === COMPACTION_COMPLETED) {
      events.push({ kind: KIND_COMPACTION_FINISHED })
    }
  } else if (message.type === MESSAGE_IDLE) {
    tally.projectedMessages += ONE
    events.push({ kind: KIND_IDLE })
  } else if (message.type === MESSAGE_SYNTHETIC) {
    tally.syntheticMessages += ONE
  } else {
    tally.otherMessages += ONE
  }
}

function collectAssistant(
  message: StoredMessage,
  cutoff: number,
  tally: ProjectionTally,
  events: Array<ReviewEvent>,
): void {
  for (const part of message.parts) {
    if (part.createdAt > cutoff) {
      tally.partsAfterCutoff += ONE
    } else {
      collectPart(message.id, part, tally, events)
    }
  }
  const step = stepEventOf(message)
  if (step) {
    events.push(step)
  } else {
    tally.unfinishedSteps += ONE
  }
}

function collectPart(messageID: string, part: StoredPart, tally: ProjectionTally, events: Array<ReviewEvent>): void {
  tally.projectedParts += ONE
  if (part.type === PART_TEXT) {
    events.push({ kind: KIND_TEXT_FINISHED, messageID, text: part.text })
  } else if (part.type === PART_TOOL) {
    collectTool(messageID, part, tally, events)
  } else {
    tally.excludedParts += ONE
  }
}

function collectTool(messageID: string, part: StoredPart, tally: ProjectionTally, events: Array<ReviewEvent>): void {
  if (part.status !== TOOL_COMPLETED && part.status !== TOOL_ERROR) {
    tally.unfinishedToolParts += ONE
  } else if (typeof part.callID === "string") {
    events.push(toolCallEvent(messageID, part, part.callID))
  } else {
    tally.excludedParts += ONE
  }
}

function toolCallEvent(messageID: string, part: StoredPart, callID: string): ReviewEvent {
  return {
    kind: KIND_TOOL_FINISHED,
    messageID,
    callID,
    tool: part.tool,
    input: part.input,
    status: part.status,
    output: part.output,
  }
}

function stepEventOf(message: StoredMessage): MaybeReviewEvent {
  if (message.finish === FINISH_ERROR || message.finish === FINISH_CONTENT_FILTER) {
    return { kind: KIND_STEP_FAILED, messageID: message.id, stepID: message.id, detail: message.error }
  }
  if (message.finish === FINISH_STOP || message.finish === FINISH_TOOL_CALLS) {
    return endedEvent(message.id, message.tokens)
  }
  return null
}

function endedEvent(messageID: string, tokens: MaybeTokens): MaybeReviewEvent {
  if (!tokens) {
    return null
  }
  const usage = {
    input: tokens.input,
    output: tokens.output,
    cacheRead: tokens.cacheRead,
    cacheWrite: tokens.cacheWrite,
  }
  return { kind: KIND_STEP_ENDED, messageID, stepID: messageID, tokens: usage }
}

export function emptyTally(): ProjectionTally {
  return {
    messages: ZERO,
    projectedMessages: ZERO,
    messagesAfterCutoff: ZERO,
    syntheticMessages: ZERO,
    otherMessages: ZERO,
    parts: ZERO,
    projectedParts: ZERO,
    partsAfterCutoff: ZERO,
    excludedParts: ZERO,
    unfinishedToolParts: ZERO,
    unfinishedSteps: ZERO,
  }
}
