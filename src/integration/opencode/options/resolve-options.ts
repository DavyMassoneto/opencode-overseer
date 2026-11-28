import { Schema } from "effect"
import { MAX_THRESHOLD_SECONDS, MILLISECONDS_PER_SECOND } from "../foreground"
import { type OpenCodeHost } from "../types"
import {
  DEFAULT_THRESHOLD_SECONDS,
  REASON_DISABLED,
  REASON_INVALID_OPTIONS,
  REASON_INVALID_THRESHOLD,
} from "./constants"
import { PLUGIN_OPTIONS } from "./schemas"
import { type Resolution } from "./types"

function rejected(reason: string): Resolution {
  return { kind: "rejected", options: { thresholdMs: DEFAULT_THRESHOLD_SECONDS * MILLISECONDS_PER_SECOND }, reason }
}

export function resolveForegroundOptions(raw: OpenCodeHost["options"]): Resolution {
  try {
    const decoded = Schema.decodeUnknownSync(PLUGIN_OPTIONS)(raw, { onExcessProperty: "error" })
    const foreground = decoded.foreground
    const enabled = foreground ? foreground.enabled : undefined
    const seconds = foreground ? foreground.thresholdSeconds : undefined
    const threshold = typeof seconds === "number" ? seconds : DEFAULT_THRESHOLD_SECONDS
    const invalid = !Number.isSafeInteger(threshold) || threshold <= 0 || threshold > MAX_THRESHOLD_SECONDS
    if (invalid) {
      return rejected(REASON_INVALID_THRESHOLD)
    }
    const options = { thresholdMs: threshold * MILLISECONDS_PER_SECOND }
    if (enabled === false) {
      return { kind: "rejected", options, reason: REASON_DISABLED }
    }
    return { kind: "resolved", options, reason: "" }
  } catch {
    return rejected(REASON_INVALID_OPTIONS)
  }
}
