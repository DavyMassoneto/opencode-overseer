import { IDLE_HOOK } from "./constants"
import { observationOfEvent } from "./foreground"
import { type EventReader, type ForegroundObserver, type HookRegistration, type OpenCodeHost } from "./types"

export function ignoreFailure(): void {}

async function consumeEvents(host: OpenCodeHost, signal: AbortSignal, observer: ForegroundObserver): Promise<void> {
  const directory = host.location.directory
  for await (const event of host.event.subscribe({ signal })) {
    const observation = observationOfEvent(event, directory)
    if (observation) {
      observer.observe(observation)
    }
  }
}

function closeAll(registrations: ReadonlyArray<HookRegistration>): void {
  for (const registration of registrations) {
    registration.dispose().catch(ignoreFailure)
  }
}

export function readEvents(host: OpenCodeHost, signal: AbortSignal, observer: ForegroundObserver): EventReader {
  const registrations: Array<HookRegistration> = []
  consumeEvents(host, signal, observer).catch(ignoreFailure)
  host.session
    .hook(IDLE_HOOK, (idle) => {
      observer.observe({ kind: "session-idle", at: Date.now(), sessionID: idle.sessionID })
    })
    .then((registration) => registrations.push(registration))
    .catch(ignoreFailure)
  return { close: () => closeAll(registrations) }
}
