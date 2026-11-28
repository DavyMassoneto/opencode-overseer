import {
  confirmBlocking,
  deliverNotice,
  type HookRegistration,
  ignoreFailure,
  readEvents,
  registerToolHooks,
  resolveForegroundOptions,
} from "#vigia/integration"
import { createForeground } from "#vigia/modules"
import { type VigiaCleanup, type VigiaHost } from "./types"

export function compose(host: VigiaHost): VigiaCleanup {
  const resolution = resolveForegroundOptions(host.options)
  if (resolution.kind !== "resolved") {
    return stopNothing
  }
  const controller = new AbortController()
  const foreground = createForeground(
    {
      schedule: (callback, delayMs) => {
        const handle = setTimeout(callback, delayMs)
        return { cancel: () => clearTimeout(handle) }
      },
      confirm: (target) => confirmBlocking(host, target),
      deliver: (notice) => deliverNotice(host, notice),
    },
    resolution.options,
  )
  const reader = readEvents(host, controller.signal, foreground)
  const registrations: Array<HookRegistration> = []
  registerToolHooks(host, foreground)
    .then((hooks) => registrations.push(...hooks))
    .catch(ignoreFailure)
  return () => {
    controller.abort()
    foreground.dispose()
    reader.close()
    for (const hook of registrations) {
      hook.dispose().catch(ignoreFailure)
    }
  }
}

function stopNothing(): void {}
