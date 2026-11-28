import { type ClosedWindow } from "#vigia/modules/review/public"
import {
  FLAG_CUTOFF,
  FLAG_DB,
  FLAG_EPISODES,
  FLAG_MAX_PROMPT_BYTES,
  FLAG_SCRATCH,
  FLAG_TOOL_CALLS,
  FLAG_WORK_TOKENS,
  ONE,
  ZERO,
} from "./constants"

export function hasEvidence(window: ClosedWindow, evidence: ReadonlyArray<string>): boolean {
  const identifiers = new Set<string>()
  identifiers.add(window.objectiveKey)
  for (const collected of window.events) {
    identifiers.add(collected.event.messageID)
  }
  let found = ZERO
  for (const identifier of evidence) {
    if (identifiers.has(identifier)) {
      found += ONE
    }
  }
  return found === evidence.length
}

export function isKnownFlag(flag: string): boolean {
  if (flag === FLAG_DB) {
    return true
  }
  if (flag === FLAG_SCRATCH) {
    return true
  }
  if (flag === FLAG_CUTOFF) {
    return true
  }
  if (flag === FLAG_EPISODES) {
    return true
  }
  if (flag === FLAG_MAX_PROMPT_BYTES) {
    return true
  }
  if (flag === FLAG_WORK_TOKENS) {
    return true
  }
  return flag === FLAG_TOOL_CALLS
}

export function isPositiveInteger(text: string): boolean {
  const value = Number(text)
  return Number.isInteger(value) && value > ZERO
}
