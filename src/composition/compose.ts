import {
  confirmBlocking,
  createReviewIntegration,
  deliverNotice,
  type HookRegistration,
  ignoreFailure,
  REVIEW_KEY,
  readEvents,
  registerToolHooks,
  reportOptionsDiagnostic,
  resolveForegroundOptions,
  resolveReviewOptions,
} from "#vigia/integration"
import { createForeground, type Foreground } from "#vigia/modules"
import { type MaybeReviewIntegration, type VigiaCleanup, type VigiaHost } from "./types"

export function compose(host: VigiaHost): VigiaCleanup {
  const resolution = resolveForegroundOptions(host.options)
  if (resolution.kind !== "resolved") {
    return stopNothing
  }
  const review = reviewOf(host)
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
  const reader = readEvents(host, controller.signal, foreground, review ? review.sink : null)
  const registrations: Array<HookRegistration> = []
  startHooks(host, foreground, review, registrations)
  return () => {
    controller.abort()
    foreground.dispose()
    reader.close()
    if (review) {
      review.session.stop()
    }
    for (const hook of registrations) {
      hook.dispose().catch(ignoreFailure)
    }
  }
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

function startHooks(
  host: VigiaHost,
  foreground: Foreground,
  review: MaybeReviewIntegration,
  registrations: Array<HookRegistration>,
): void {
  registerToolHooks(host, foreground)
    .then((hooks) => registrations.push(...hooks))
    .catch(ignoreFailure)
  if (review) {
    review
      .register()
      .then((hooks) => registrations.push(...hooks))
      .catch(ignoreFailure)
  }
}

function stopNothing(): void {}
