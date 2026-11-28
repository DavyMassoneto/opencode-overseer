import { type ForegroundObserver, type HookRegistration } from "../types"

export interface Wiring {
  observer: ForegroundObserver
  registrations: ReadonlyArray<HookRegistration>
}
