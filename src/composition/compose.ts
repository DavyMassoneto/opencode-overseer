import {
  confirmBlocking,
  createReviewIntegration,
  deliverNotice,
  type EventReader,
  ignoreFailure,
  REVIEW_KEY,
  readEvents,
  registerToolHooks,
  reportOptionsDiagnostic,
  resolveForegroundOptions,
  resolveReviewOptions,
} from "#vigia/integration"
import { createForeground, type Foreground, type Notice } from "#vigia/modules"
import { attachHooks, createLifecycle, deferTask, stopLifecycle } from "./lifecycle"
import { type MaybeReviewIntegration, type VigiaCleanup, type VigiaHost, type VigiaLifecycle } from "./types"

export function compose(host: VigiaHost): VigiaCleanup {
  const resolution = resolveForegroundOptions(host.options)
  if (resolution.kind !== "resolved") {
    return stopNothing
  }
  const lifecycle = createLifecycle()
  const review = reviewOf(host)
  const controller = new AbortController()
  const foreground = createForeground(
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
  const reader = readEvents(host, controller.signal, foreground, review ? review.sink : null, () =>
    stopLifecycle(lifecycle),
  )
  deferTask(lifecycle, () => closeLoad(controller, foreground, reader, review))
  attachHooks(lifecycle, registerToolHooks(host, foreground))
  if (review) {
    attachHooks(lifecycle, review.register())
  }
  return () => stopLifecycle(lifecycle)
}

function deliverWhenLive(lifecycle: VigiaLifecycle, host: VigiaHost, notice: Notice): Promise<void> {
  if (lifecycle.stopped) {
    return Promise.resolve()
  }
  return deliverNotice(host, notice)
}

function reviewOf(host: VigiaHost): MaybeReviewIntegration {
  const resolution = resolveReviewOptions(host.options)
  if (resolution.kind === "rejected") {
    reportOptionsDiagnostic(resolution.key ? resolution.key : REVIEW_KEY, resolution.reason)
  }
  if (resolution.kind === "active" && resolution.options) {
    try {
      return createReviewIntegration(host, resolution.options)
    } catch {
      ignoreFailure()
    }
  }
  return null
}

function closeLoad(
  controller: AbortController,
  foreground: Foreground,
  reader: EventReader,
  review: MaybeReviewIntegration,
): void {
  controller.abort()
  foreground.dispose()
  reader.close()
  if (review) {
    review.session.stop()
  }
}

function stopNothing(): void {}
