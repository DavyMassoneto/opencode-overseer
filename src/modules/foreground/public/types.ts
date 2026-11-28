export * from "../internal"

import {
  type CancelHandle,
  type Confirmation,
  type Notice,
  type Observation,
  type Target,
  type Tick,
} from "../internal"

export interface ForegroundOptions {
  thresholdMs: number
}

export interface Foreground {
  observe(observation: Observation): void
  dispose(): void
}

export interface ForegroundPorts {
  schedule(callback: Tick, delayMs: number): CancelHandle
  confirm(target: Target, elapsedSeconds: number): Promise<Confirmation>
  deliver(notice: Notice): Promise<void>
}
