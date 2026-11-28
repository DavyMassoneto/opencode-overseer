import {
  CALL_KEY_SEPARATOR,
  KIND_COMPACTION_FINISHED,
  KIND_FOREGROUND_RECORDED,
  KIND_IDLE,
  KIND_INBOX_CANCELLED,
  KIND_INBOX_DELIVERED,
  KIND_INBOX_ENQUEUED,
  KIND_STEP_ENDED,
  KIND_STEP_FAILED,
  KIND_TEXT_FINISHED,
  KIND_TOOL_FINISHED,
  WORK_ASSISTANT_TEXT,
  WORK_FAILED_STEP,
  WORK_FOREGROUND_NOTICE,
  WORK_TOOL_CALL,
  ZERO_COUNT,
} from "./constants"
import { newWorkForStep, nextBase } from "./estimate"
import { cancelInbox, deliverInbox, enqueueInbox } from "./objective"
import {
  type AssistantTextEvent,
  type FailedStepEvent,
  type ForegroundNoticeEvent,
  type ForegroundRecordedEvent,
  type PendingInbox,
  type ReviewEvent,
  type ReviewWorkState,
  type StepEndedEvent,
  type StepFailedEvent,
  type TextFinishedEvent,
  type ToolCallEvent,
  type ToolFinishedEvent,
  type WorkThresholds,
} from "./types"
import { appendEvent, closeWindow, idleCutReason, stepCutReason } from "./windows"

export function initialWorkState(thresholds: WorkThresholds): ReviewWorkState {
  return {
    thresholds,
    inbox: new Map<string, PendingInbox>(),
    objective: null,
    base: null,
    work: ZERO_COUNT,
    calls: ZERO_COUNT,
    seen: new Set<string>(),
    counted: new Set<string>(),
    events: [],
    windows: [],
  }
}

export function reduceWork(state: ReviewWorkState, event: ReviewEvent): ReviewWorkState {
  switch (event.kind) {
    case KIND_INBOX_ENQUEUED:
      return enqueueInbox(state, event)
    case KIND_INBOX_DELIVERED:
      return deliverInbox(state, event)
    case KIND_INBOX_CANCELLED:
      return cancelInbox(state, event)
    case KIND_STEP_ENDED:
      return withStepEnded(state, event)
    case KIND_STEP_FAILED:
      return withStepFailed(state, event)
    case KIND_TOOL_FINISHED:
      return withToolFinished(state, event)
    case KIND_TEXT_FINISHED:
      return withTextFinished(state, event)
    case KIND_FOREGROUND_RECORDED:
      return withForegroundRecorded(state, event)
    case KIND_COMPACTION_FINISHED:
      return withCompaction(state)
    case KIND_IDLE:
      return withIdle(state)
  }
}

function withStepEnded(state: ReviewWorkState, event: StepEndedEvent): ReviewWorkState {
  if (!state.objective) {
    return state
  }
  if (state.seen.has(event.stepID)) {
    return state
  }
  const seen = new Set(state.seen)
  seen.add(event.stepID)
  const next: ReviewWorkState = {
    ...state,
    seen,
    base: nextBase(event.tokens),
    work: state.work + newWorkForStep(state.base, event.tokens),
  }
  return cutAfterStep(next)
}

function withStepFailed(state: ReviewWorkState, event: StepFailedEvent): ReviewWorkState {
  if (!state.objective) {
    return state
  }
  if (state.seen.has(event.stepID)) {
    return state
  }
  const seen = new Set(state.seen)
  seen.add(event.stepID)
  const evidence: FailedStepEvent = {
    kind: WORK_FAILED_STEP,
    messageID: event.messageID,
    stepID: event.stepID,
    detail: event.detail,
  }
  return { ...state, seen, events: appendEvent(state.events, evidence) }
}

function withToolFinished(state: ReviewWorkState, event: ToolFinishedEvent): ReviewWorkState {
  if (!state.objective) {
    return state
  }
  const key = event.messageID + CALL_KEY_SEPARATOR + event.callID
  if (state.counted.has(key)) {
    return state
  }
  const counted = new Set(state.counted)
  counted.add(key)
  const call: ToolCallEvent = {
    kind: WORK_TOOL_CALL,
    messageID: event.messageID,
    callID: event.callID,
    tool: event.tool,
    input: event.input,
    status: event.status,
    output: event.output,
  }
  const next: ReviewWorkState = {
    ...state,
    counted,
    calls: state.calls + 1,
    events: appendEvent(state.events, call),
  }
  return cutAfterStep(next)
}

function withTextFinished(state: ReviewWorkState, event: TextFinishedEvent): ReviewWorkState {
  if (!state.objective) {
    return state
  }
  const text: AssistantTextEvent = { kind: WORK_ASSISTANT_TEXT, messageID: event.messageID, text: event.text }
  return { ...state, events: appendEvent(state.events, text) }
}

function withForegroundRecorded(state: ReviewWorkState, event: ForegroundRecordedEvent): ReviewWorkState {
  if (!state.objective) {
    return state
  }
  const notice: ForegroundNoticeEvent = {
    kind: WORK_FOREGROUND_NOTICE,
    messageID: event.messageID,
    callID: event.callID,
    text: event.text,
  }
  return { ...state, events: appendEvent(state.events, notice) }
}

function withCompaction(state: ReviewWorkState): ReviewWorkState {
  return { ...state, base: null }
}

function withIdle(state: ReviewWorkState): ReviewWorkState {
  if (!state.objective) {
    return state
  }
  const reason = idleCutReason(state.thresholds, state.work, state.calls)
  if (!reason) {
    return state
  }
  return closeWindow(state, reason)
}

function cutAfterStep(state: ReviewWorkState): ReviewWorkState {
  const reason = stepCutReason(state.thresholds, state.work, state.calls)
  if (!reason) {
    return state
  }
  return closeWindow(state, reason)
}
