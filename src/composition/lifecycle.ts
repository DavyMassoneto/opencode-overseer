import { type HookRegistration, ignoreFailure } from "#overseer/integration"
import { type OverseerLifecycle, type StopTask } from "./types"

export function createLifecycle(): OverseerLifecycle {
  return { stopped: false, tasks: [] }
}

export function deferTask(lifecycle: OverseerLifecycle, task: StopTask): void {
  if (lifecycle.stopped) {
    runTask(task)
  } else {
    lifecycle.tasks.push(task)
  }
}

export function stopLifecycle(lifecycle: OverseerLifecycle): void {
  if (!lifecycle.stopped) {
    lifecycle.stopped = true
    const tasks = lifecycle.tasks
    lifecycle.tasks = []
    for (const task of tasks) {
      runTask(task)
    }
  }
}

export function attachHooks(
  lifecycle: OverseerLifecycle,
  registrations: Promise<ReadonlyArray<HookRegistration>>,
): void {
  registrations.then((hooks) => disposeHooks(lifecycle, hooks)).catch(ignoreFailure)
}

function disposeHooks(lifecycle: OverseerLifecycle, hooks: ReadonlyArray<HookRegistration>): void {
  for (const hook of hooks) {
    deferTask(lifecycle, () => disposeHook(hook))
  }
}

function runTask(task: StopTask): void {
  try {
    task()
  } catch {
    ignoreFailure()
  }
}

function disposeHook(hook: HookRegistration): void {
  hook.dispose().catch(ignoreFailure)
}
