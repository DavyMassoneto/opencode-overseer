import { ACTION_ABORT_INFERENCE } from "./constants"
import { withDeletion } from "./schedule"
import { type RunnerRuntime } from "./types"

export function abortInference(runtime: RunnerRuntime, childID: string): void {
  const call = runtime.calls.get(childID)
  if (call) {
    call.abort()
  }
}

export function forgetSession(runtime: RunnerRuntime, sessionID: string): void {
  if (!runtime.stopped) {
    const reduction = withDeletion(runtime.schedule, { kind: "deletion", sessionID })
    runtime.schedule = reduction.state
    for (const action of reduction.actions) {
      if (action.kind === ACTION_ABORT_INFERENCE) {
        abortInference(runtime, action.childID)
      }
    }
  }
}
