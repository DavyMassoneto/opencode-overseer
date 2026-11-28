import { type HookRegistration, ignoreFailure } from "#vigia/integration"
import { type StopTask, type VigiaLifecycle } from "./types"

export function createLifecycle(): VigiaLifecycle {
  return { stopped: false, tasks: [] }
}

export function deferTask(lifecycle: VigiaLifecycle, task: StopTask): void {
  if (lifecycle.stopped) {
    runTask(task)
  } else {
    lifecycle.tasks.push(task)
  }
}

export function stopLifecycle(lifecycle: VigiaLifecycle): void {
  if (!lifecycle.stopped) {
    lifecycle.stopped = true
    const tasks = lifecycle.tasks
    lifecycle.tasks = []
    for (const task of tasks) {
      runTask(task)
    }
  }
}

export function attachHooks(lifecycle: VigiaLifecycle, registrations: Promise<ReadonlyArray<HookRegistration>>): void {
  registrations.then((hooks) => disposeHooks(lifecycle, hooks)).catch(ignoreFailure)
}

function disposeHooks(lifecycle: VigiaLifecycle, hooks: ReadonlyArray<HookRegistration>): void {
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
