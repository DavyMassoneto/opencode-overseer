import {
  ACTION_CANCEL,
  type Action,
  buildNotice,
  type CallPhase,
  type CallState,
  elapsedSeconds,
  type ForegroundState,
  type MaybeCall,
  type NoticeInput,
  PHASE_ARMED,
  PHASE_NOTIFIED,
  PHASE_TERMINAL,
  type Runtime,
  reduce,
  withCall,
} from "../internal"
import {
  type Confirmation,
  type Foreground,
  type ForegroundOptions,
  type ForegroundPorts,
  type MaybeTarget,
  type Observation,
} from "./types"

export function initialState(thresholdMs: number): ForegroundState {
  return {
    thresholdMs,
    calls: new Map<string, CallState>(),
    shells: new Map(),
    parents: new Map(),
    commands: new Map(),
  }
}

export function callOf(state: ForegroundState, callID: string): MaybeCall {
  const found = state.calls.get(callID)
  if (found) {
    return found
  }
  return null
}

export function markPhase(state: ForegroundState, callID: string, phase: CallPhase): ForegroundState {
  const call = state.calls.get(callID)
  if (!call) {
    return state
  }
  return withCall(state, { ...call, phase })
}

export function createForeground(ports: ForegroundPorts, options: ForegroundOptions): Foreground {
  const runtime: Runtime = { state: initialState(options.thresholdMs), timers: new Map(), disposed: false }
  return {
    observe: (observation: Observation) => receive(runtime, ports, observation),
    dispose: () => receive(runtime, ports, { kind: "unload", at: Date.now() }),
  }
}

function receive(runtime: Runtime, ports: ForegroundPorts, observation: Observation): void {
  if (!runtime.disposed) {
    const reduction = reduce(runtime.state, observation)
    runtime.state = reduction.state
    applyActions(runtime, ports, reduction.actions)
    if (observation.kind === "unload") {
      runtime.disposed = true
    }
  }
}

function applyActions(runtime: Runtime, ports: ForegroundPorts, actions: ReadonlyArray<Action>): void {
  for (const action of actions) {
    if (action.kind === ACTION_CANCEL) {
      cancelTimer(runtime, action.callID)
    } else {
      armTimer(runtime, ports, action)
    }
  }
}

function cancelTimer(runtime: Runtime, callID: string): void {
  const handle = runtime.timers.get(callID)
  if (handle) {
    handle.cancel()
    runtime.timers.delete(callID)
  }
}

function armTimer(runtime: Runtime, ports: ForegroundPorts, action: Action): void {
  cancelTimer(runtime, action.callID)
  const handle = ports.schedule(() => expire(runtime, ports, action.callID), action.delayMs)
  runtime.timers.set(action.callID, handle)
}

async function expire(runtime: Runtime, ports: ForegroundPorts, callID: string): Promise<void> {
  runtime.timers.delete(callID)
  const call = callOf(runtime.state, callID)
  if (call && call.phase === PHASE_ARMED) {
    await notifyIfBlocked(runtime, ports, call)
  }
}

function targetOf(call: CallState): MaybeTarget {
  const parentID = call.parentID
  const startedAt = call.startedAt
  if (typeof parentID !== "string" || typeof startedAt !== "number") {
    return null
  }
  return { childID: call.childID, parentID, messageID: call.messageID, callID: call.callID }
}

async function notifyIfBlocked(runtime: Runtime, ports: ForegroundPorts, call: CallState): Promise<void> {
  const target = targetOf(call)
  const startedAt = call.startedAt
  if (target && typeof startedAt === "number") {
    const at = Date.now()
    const confirmation = await ports.confirm(target, elapsedSeconds(startedAt, at))
    const input: NoticeInput = { target, operationClass: call.operationClass, startedAt, at }
    await settle(runtime, ports, call.callID, confirmation, input)
  } else {
    runtime.state = markPhase(runtime.state, call.callID, PHASE_TERMINAL)
  }
}

async function settle(
  runtime: Runtime,
  ports: ForegroundPorts,
  callID: string,
  confirmation: Confirmation,
  input: NoticeInput,
): Promise<void> {
  const current: MaybeCall = callOf(runtime.state, callID)
  const armed = current ? current.phase === PHASE_ARMED : false
  const sameParent = current ? current.parentID === confirmation.parentID : false
  if (armed && sameParent && confirmation.partRunning === true) {
    const notice = buildNotice(input)
    runtime.state = markPhase(runtime.state, callID, PHASE_NOTIFIED)
    await ports.deliver(notice)
  } else {
    runtime.state = markPhase(runtime.state, callID, PHASE_TERMINAL)
  }
}
