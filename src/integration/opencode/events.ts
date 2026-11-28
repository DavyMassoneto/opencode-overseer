import { IDLE_HOOK } from "./constants"
import { observationOfEvent } from "./foreground"
import { type MaybeReviewSink } from "./review"
import {
  type EventReader,
  type ForegroundObserver,
  type HookRegistration,
  type OpenCodeHost,
  type UnloadHandler,
} from "./types"

export function ignoreFailure(): void {}

async function consumeEvents(
  host: OpenCodeHost,
  signal: AbortSignal,
  observer: ForegroundObserver,
  review: MaybeReviewSink,
  onUnload: UnloadHandler,
): Promise<void> {
  const directory = host.location.directory
  for await (const event of host.event.subscribe({ signal })) {
    if (review) {
      try {
        review.consume(event, directory)
      } catch {
        ignoreFailure()
      }
    }
    const observation = observationOfEvent(event, directory)
    if (observation) {
      observer.observe(observation)
      if (observation.kind === "unload") {
        onUnload()
      }
    }
  }
}

function closeAll(registrations: ReadonlyArray<HookRegistration>): void {
  for (const registration of registrations) {
    registration.dispose().catch(ignoreFailure)
  }
}

function keepRegistration(signal: AbortSignal, registrations: Array<HookRegistration>, hook: HookRegistration): void {
  if (signal.aborted) {
    hook.dispose().catch(ignoreFailure)
  } else {
    registrations.push(hook)
  }
}

export function readEvents(
  host: OpenCodeHost,
  signal: AbortSignal,
  observer: ForegroundObserver,
  review: MaybeReviewSink,
  onUnload: UnloadHandler,
): EventReader {
  const registrations: Array<HookRegistration> = []
  consumeEvents(host, signal, observer, review, onUnload).catch(ignoreFailure)
  host.session
    .hook(IDLE_HOOK, (idle) => {
      observer.observe({ kind: "session-idle", at: Date.now(), sessionID: idle.sessionID })
      if (review) {
        try {
          review.idle(idle.sessionID)
        } catch {
          ignoreFailure()
        }
      }
    })
    .then((registration) => keepRegistration(signal, registrations, registration))
    .catch(ignoreFailure)
  return { close: () => closeAll(registrations) }
}
