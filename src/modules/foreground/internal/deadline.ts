import { MILLISECONDS, MINIMUM_DELAY_MS } from "./constants"

export function dueAt(startedAt: number, thresholdMs: number): number {
  return startedAt + thresholdMs
}

export function delayTo(due: number, at: number): number {
  const remaining = due - at
  if (remaining < MINIMUM_DELAY_MS) {
    return MINIMUM_DELAY_MS
  }
  return remaining
}

export function elapsedSeconds(startedAt: number, at: number): number {
  return Math.floor((at - startedAt) / MILLISECONDS)
}
