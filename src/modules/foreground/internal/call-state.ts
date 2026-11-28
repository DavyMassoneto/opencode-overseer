import {
  ACTION_ARM,
  ACTION_CANCEL,
  CLASS_SHELL,
  MINIMUM_DELAY_MS,
  PHASE_ARMED,
  PHASE_NOTIFIED,
  PHASE_SEEN,
  PHASE_TERMINAL,
} from "./constants"
import { delayTo, dueAt } from "./deadline"
import { eligibilityOf } from "./eligibility"
import { classifyOperation } from "./operation-class"
import {
  type Action,
  type CallMatcher,
  type CallState,
  type ForegroundState,
  type Observation,
  type Reduction,
} from "./types"

export function withCall(state: ForegroundState, call: CallState): ForegroundState {
  const calls = new Map(state.calls)
  calls.set(call.callID, call)
  return { ...state, calls }
}

function cancelAction(callID: string): Action {
  return { kind: ACTION_CANCEL, callID, delayMs: MINIMUM_DELAY_MS }
}

function terminateWhere(state: ForegroundState, matches: CallMatcher): Reduction {
  let next = state
  const actions: Array<Action> = []
  for (const call of state.calls.values()) {
    if (matches(call) && call.phase === PHASE_ARMED) {
      next = withCall(next, { ...call, phase: PHASE_TERMINAL })
      actions.push(cancelAction(call.callID))
    }
  }
  return { state: next, actions }
}

function withParent(state: ForegroundState, observation: Observation): Reduction {
  const childID = observation.sessionID
  const parentID = observation.parentID
  if (typeof childID !== "string" || typeof parentID !== "string") {
    return { state, actions: [] }
  }
  const parents = new Map(state.parents)
  parents.set(childID, parentID)
  return { state: { ...state, parents }, actions: [] }
}

function withShell(state: ForegroundState, observation: Observation): Reduction {
  const shellID = observation.shellID
  const startedAt = observation.startedAt
  if (typeof shellID !== "string" || typeof startedAt !== "number") {
    return { state, actions: [] }
  }
  const shells = new Map(state.shells)
  shells.set(shellID, { shellID, startedAt })
  let next: ForegroundState = { ...state, shells }
  const actions: Array<Action> = []
  for (const call of state.calls.values()) {
    if (call.shellID === shellID && call.phase === PHASE_SEEN) {
      const reduction = armWhenReady(next, call, observation.at)
      next = reduction.state
      actions.push(...reduction.actions)
    }
  }
  return { state: next, actions }
}

function withObservedCall(state: ForegroundState, observation: Observation): Reduction {
  const callID = observation.callID
  const childID = observation.sessionID
  const messageID = observation.messageID
  if (typeof callID !== "string" || typeof childID !== "string" || typeof messageID !== "string") {
    return { state, actions: [] }
  }
  const existing = state.calls.get(callID)
  if (existing) {
    if (eligibilityOf(observation) === "ineligible") {
      const cancel = existing.phase === PHASE_ARMED ? [cancelAction(callID)] : []
      return { state: withCall(state, { ...existing, phase: PHASE_TERMINAL }), actions: cancel }
    }
    return { state, actions: [] }
  }
  if (eligibilityOf(observation) === "ineligible") {
    return { state, actions: [] }
  }
  const command = state.commands.get(callID)
  const operationClass = typeof command === "string" ? classifyOperation(command) : CLASS_SHELL
  const call: CallState = {
    childID,
    messageID,
    callID,
    phase: PHASE_SEEN,
    operationClass,
  }
  return { state: withCall(state, call), actions: [] }
}

function withOperationClass(state: ForegroundState, observation: Observation): Reduction {
  const callID = observation.callID
  const command = observation.command
  if (typeof callID !== "string" || typeof command !== "string") {
    return { state, actions: [] }
  }
  const commands = new Map(state.commands)
  commands.set(callID, command)
  let next: ForegroundState = { ...state, commands }
  const call = state.calls.get(callID)
  if (call) {
    next = withCall(next, { ...call, operationClass: classifyOperation(command) })
  }
  return { state: next, actions: [] }
}

function armWhenReady(state: ForegroundState, call: CallState, at: number): Reduction {
  const shellID = call.shellID
  const parentID = state.parents.get(call.childID)
  if (typeof shellID !== "string" || typeof parentID !== "string") {
    return { state: withCall(state, call), actions: [] }
  }
  const shell = state.shells.get(shellID)
  if (!shell) {
    return { state: withCall(state, call), actions: [] }
  }
  const due = dueAt(shell.startedAt, state.thresholdMs)
  const armed: CallState = { ...call, phase: PHASE_ARMED, parentID, startedAt: shell.startedAt }
  const action: Action = { kind: ACTION_ARM, callID: call.callID, delayMs: delayTo(due, at) }
  return { state: withCall(state, armed), actions: [action] }
}

function withProgress(state: ForegroundState, call: CallState, observation: Observation): Reduction {
  const shellID = observation.shellID
  if (typeof shellID !== "string") {
    return { state, actions: [] }
  }
  return armWhenReady(state, { ...call, shellID }, observation.at)
}

function withCallEvent(state: ForegroundState, observation: Observation): Reduction {
  if (observation.kind === "shell-exited") {
    const shellID = observation.shellID
    if (typeof shellID !== "string") {
      return { state, actions: [] }
    }
    return terminateWhere(state, (call) => call.shellID === shellID)
  }
  const callID = observation.callID
  if (typeof callID !== "string") {
    return { state, actions: [] }
  }
  const call = state.calls.get(callID)
  if (!call || call.phase === PHASE_TERMINAL || call.phase === PHASE_NOTIFIED) {
    return { state, actions: [] }
  }
  if (observation.kind === "tool-progress") {
    return withProgress(state, call, observation)
  }
  if (call.phase === PHASE_ARMED) {
    return { state: withCall(state, { ...call, phase: PHASE_TERMINAL }), actions: [cancelAction(call.callID)] }
  }
  return { state, actions: [] }
}

export function reduce(state: ForegroundState, observation: Observation): Reduction {
  if (observation.kind === "session-created") {
    return withParent(state, observation)
  }
  if (observation.kind === "shell-created") {
    return withShell(state, observation)
  }
  if (observation.kind === "unload") {
    return terminateWhere(state, (call) => call.phase === PHASE_ARMED)
  }
  if (observation.kind === "session-idle") {
    const idleSession = observation.sessionID
    if (typeof idleSession !== "string") {
      return { state, actions: [] }
    }
    return terminateWhere(state, (call) => call.childID === idleSession)
  }
  if (observation.kind === "session-deleted") {
    const deletedSession = observation.sessionID
    if (typeof deletedSession !== "string") {
      return { state, actions: [] }
    }
    return terminateWhere(state, (call) => call.childID === deletedSession || call.parentID === deletedSession)
  }
  if (observation.kind === "tool-before") {
    return withObservedCall(state, observation)
  }
  if (observation.kind === "tool-called") {
    return withOperationClass(state, observation)
  }
  return withCallEvent(state, observation)
}
