import { MINIMUM_PENDING_CALLS, REASON_OBJECTIVE, SOURCE_USER, ZERO_COUNT } from "./constants"
import {
  type InboxCancelledEvent,
  type InboxDeliveredEvent,
  type InboxEnqueuedEvent,
  type MaybeObjective,
  type Objective,
  type PendingInbox,
  type ReviewWorkState,
} from "./types"
import { closeWindow } from "./windows"

export function enqueueInbox(state: ReviewWorkState, event: InboxEnqueuedEvent): ReviewWorkState {
  const pending: PendingInbox = { text: event.text, source: event.source }
  const inbox = new Map(state.inbox)
  inbox.set(event.inboxID, pending)
  return { ...state, inbox }
}

export function cancelInbox(state: ReviewWorkState, event: InboxCancelledEvent): ReviewWorkState {
  const pending = state.inbox.get(event.inboxID)
  if (!pending) {
    return state
  }
  const inbox = new Map(state.inbox)
  inbox.delete(event.inboxID)
  return { ...state, inbox }
}

export function deliverInbox(state: ReviewWorkState, event: InboxDeliveredEvent): ReviewWorkState {
  const pending = state.inbox.get(event.inboxID)
  if (!pending) {
    return state
  }
  const inbox = new Map(state.inbox)
  inbox.delete(event.inboxID)
  if (pending.source !== SOURCE_USER) {
    return { ...state, inbox }
  }
  const objective = objectiveAfter(state.objective, event.messageID, pending.text)
  return startGeneration({ ...state, inbox }, objective)
}

function objectiveAfter(current: MaybeObjective, messageID: string, text: string): Objective {
  if (current) {
    return { key: messageID, initial: current.initial, latest: text }
  }
  return { key: messageID, initial: text, latest: text }
}

function startGeneration(state: ReviewWorkState, objective: Objective): ReviewWorkState {
  return {
    ...closedPending(state),
    objective,
    work: ZERO_COUNT,
    calls: ZERO_COUNT,
    events: [],
  }
}

function closedPending(state: ReviewWorkState): ReviewWorkState {
  if (state.calls >= MINIMUM_PENDING_CALLS) {
    return closeWindow(state, REASON_OBJECTIVE)
  }
  return state
}
