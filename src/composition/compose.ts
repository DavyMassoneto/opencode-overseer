import {
  confirmBlocking,
  createReviewIntegration,
  deliverNotice,
  type EventReader,
  type ForegroundObserver,
  ignoreFailure,
  REVIEW_KEY,
  type Resolution,
  readEvents,
  registerToolHooks,
  reportOptionsDiagnostic,
  resolveForegroundOptions,
  resolveReviewOptions,
} from "#overseer/integration"
import { createForeground, type Notice } from "#overseer/modules"
import { attachHooks, createLifecycle, deferTask, stopLifecycle } from "./lifecycle"
import {
  type MaybeForeground,
  type MaybeReviewIntegration,
  type OverseerCleanup,
  type OverseerHost,
  type OverseerLifecycle,
} from "./types"

export function compose(host: OverseerHost): OverseerCleanup {
  const resolution = resolveForegroundOptions(host.options)
  const lifecycle = createLifecycle()
  const review = reviewOf(host, lifecycle)
  const foreground = foregroundOf(host, lifecycle, resolution)
  if (!foreground && !review) {
    return stopNothing
  }
  const controller = new AbortController()
  let observer: ForegroundObserver = { observe: ignoreFailure }
  if (foreground) {
    observer = foreground
  }
  const reader = readEvents(host, controller.signal, observer, review ? review.sink : null, () =>
    stopLifecycle(lifecycle),
  )
  deferTask(lifecycle, () => closeLoad(controller, foreground, reader, review))
  if (foreground) {
    attachHooks(lifecycle, registerToolHooks(host, foreground))
  }
  if (review) {
    attachHooks(lifecycle, review.register())
  }
  return () => stopLifecycle(lifecycle)
}

function foregroundOf(host: OverseerHost, lifecycle: OverseerLifecycle, resolution: Resolution): MaybeForeground {
  if (resolution.kind !== "resolved") {
    return null
  }
  return createForeground(
    {
      schedule: (callback, delayMs) => {
        const handle = setTimeout(callback, delayMs)
        return { cancel: () => clearTimeout(handle) }
      },
      confirm: (target) => confirmBlocking(host, target),
      deliver: (notice) => deliverWhenLive(lifecycle, host, notice),
    },
    resolution.options,
  )
}

function deliverWhenLive(lifecycle: OverseerLifecycle, host: OverseerHost, notice: Notice): Promise<void> {
  if (lifecycle.stopped) {
    return Promise.resolve()
  }
  return deliverNotice(host, notice)
}

function reviewOf(host: OverseerHost, lifecycle: OverseerLifecycle): MaybeReviewIntegration {
  const resolution = resolveReviewOptions(host.options)
  if (resolution.kind === "rejected") {
    reportOptionsDiagnostic(resolution.key ? resolution.key : REVIEW_KEY, resolution.reason)
  }
  if (resolution.kind === "active" && resolution.options) {
    try {
      return createReviewIntegration(host, resolution.options, () => !lifecycle.stopped)
    } catch {
      ignoreFailure()
    }
  }
  return null
}

function closeLoad(
  controller: AbortController,
  foreground: MaybeForeground,
  reader: EventReader,
  review: MaybeReviewIntegration,
): void {
  controller.abort()
  if (foreground) {
    foreground.dispose()
  }
  reader.close()
  if (review) {
    review.session.stop()
  }
}

function stopNothing(): void {}
