import { Schema } from "effect"
import { MAX_THRESHOLD_SECONDS, MILLISECONDS_PER_SECOND } from "../foreground"
import { type OpenCodeHost } from "../types"
import {
  DEFAULT_MAX_NOTICES_PER_OBJECTIVE,
  DEFAULT_MAX_PROMPT_BYTES,
  DEFAULT_THRESHOLD_SECONDS,
  DEFAULT_TOOL_CALLS,
  DEFAULT_WORK_TOKENS,
  REASON_DISABLED,
  REASON_INVALID_OPTIONS,
  REASON_INVALID_THRESHOLD,
  REASON_REVIEW_ENABLED_FALSE,
  REASON_REVIEW_INVALID,
  REASON_REVIEW_MODEL_MALFORMED,
  REASON_REVIEW_MODEL_MISSING,
  REASON_REVIEW_TYPE,
  REASON_REVIEW_UNKNOWN_KEY,
  REASON_REVIEW_VALUE,
  REVIEW_ENABLED_KEY,
  REVIEW_KEY,
  REVIEW_KEYS,
  REVIEW_MAX_NOTICES_KEY,
  REVIEW_MAX_PROMPT_BYTES_KEY,
  REVIEW_MINIMUM,
  REVIEW_MODEL_KEY,
  REVIEW_MODEL_SEPARATOR,
  REVIEW_TOOL_CALLS_KEY,
  REVIEW_WORK_TOKENS_KEY,
} from "./constants"
import { PLUGIN_OPTIONS, REVIEW_BLOCK, REVIEW_ROOT } from "./schemas"
import {
  type BooleanField,
  type MaybeKey,
  type MaybeString,
  type ModelField,
  type NumberField,
  type Resolution,
  type ReviewOptionsValues,
  type ReviewResolution,
  type ReviewResultKind,
  type TextField,
} from "./types"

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

function reviewResult(kind: ReviewResultKind, key: MaybeKey, reason: string): ReviewResolution {
  return { kind, options: null, key, reason }
}

function inactiveReview(reason: string): ReviewResolution {
  return reviewResult("inactive", null, reason)
}

function rejectedReview(key: string, reason: string): ReviewResolution {
  return reviewResult("rejected", key, reason)
}

function reviewKeyOf(field: string): string {
  return `${REVIEW_KEY}.${field}`
}

export function resolveReviewOptions(raw: OpenCodeHost["options"]): ReviewResolution {
  try {
    const root = Schema.decodeUnknownSync(REVIEW_ROOT)(raw, { onExcessProperty: "error" })
    if (!Object.hasOwn(root, REVIEW_KEY)) {
      return inactiveReview(REASON_REVIEW_MODEL_MISSING)
    }
    const fields = Schema.decodeUnknownSync(REVIEW_BLOCK)(root.review)
    return validReview(fields)
  } catch {
    return rejectedReview(REVIEW_KEY, REASON_REVIEW_INVALID)
  }
}

function validReview(fields: Schema.Schema.Type<typeof REVIEW_BLOCK>): ReviewResolution {
  const unknown = unknownReviewKey(fields)
  if (unknown) {
    return rejectedReview(reviewKeyOf(unknown), REASON_REVIEW_UNKNOWN_KEY)
  }
  const enabled = booleanField(fields, REVIEW_ENABLED_KEY)
  if (!enabled.valid) {
    return rejectedReview(reviewKeyOf(REVIEW_ENABLED_KEY), REASON_REVIEW_TYPE)
  }
  if (!enabled.value) {
    return inactiveReview(REASON_REVIEW_ENABLED_FALSE)
  }
  if (!Object.hasOwn(fields, REVIEW_MODEL_KEY)) {
    return inactiveReview(REASON_REVIEW_MODEL_MISSING)
  }
  const model = modelField(fields)
  if (!model.valid) {
    return rejectedReview(reviewKeyOf(REVIEW_MODEL_KEY), REASON_REVIEW_MODEL_MALFORMED)
  }
  return activeReview(fields, model)
}

function activeReview(fields: Schema.Schema.Type<typeof REVIEW_BLOCK>, model: ModelField): ReviewResolution {
  const workTokens = numberField(fields, REVIEW_WORK_TOKENS_KEY, DEFAULT_WORK_TOKENS)
  const toolCalls = numberField(fields, REVIEW_TOOL_CALLS_KEY, DEFAULT_TOOL_CALLS)
  const maxPromptBytes = numberField(fields, REVIEW_MAX_PROMPT_BYTES_KEY, DEFAULT_MAX_PROMPT_BYTES)
  const maxNotices = numberField(fields, REVIEW_MAX_NOTICES_KEY, DEFAULT_MAX_NOTICES_PER_OBJECTIVE)
  const numbers = [
    { field: REVIEW_WORK_TOKENS_KEY, outcome: workTokens },
    { field: REVIEW_TOOL_CALLS_KEY, outcome: toolCalls },
    { field: REVIEW_MAX_PROMPT_BYTES_KEY, outcome: maxPromptBytes },
    { field: REVIEW_MAX_NOTICES_KEY, outcome: maxNotices },
  ]
  for (const entry of numbers) {
    if (!entry.outcome.valid) {
      return rejectedReview(reviewKeyOf(entry.field), REASON_REVIEW_VALUE)
    }
  }
  const options: ReviewOptionsValues = {
    model: { providerID: model.providerID, modelID: model.modelID },
    workTokens: workTokens.value,
    toolCalls: toolCalls.value,
    maxPromptBytes: maxPromptBytes.value,
    maxNoticesPerObjective: maxNotices.value,
  }
  return { kind: "active", options, key: null, reason: "" }
}

function unknownReviewKey(fields: Schema.Schema.Type<typeof REVIEW_BLOCK>): MaybeString {
  for (const key of Object.keys(fields)) {
    if (!REVIEW_KEYS.has(key)) {
      return key
    }
  }
  return null
}

function booleanField(fields: Schema.Schema.Type<typeof REVIEW_BLOCK>, key: string): BooleanField {
  if (!Object.hasOwn(fields, key)) {
    return { valid: true, value: true }
  }
  const value = fields[key]
  if (typeof value === "boolean") {
    return { valid: true, value }
  }
  return { valid: false, value: true }
}

function textField(fields: Schema.Schema.Type<typeof REVIEW_BLOCK>, key: string): TextField {
  const value = fields[key]
  if (typeof value === "string") {
    return { valid: true, value }
  }
  return { valid: false, value: "" }
}

function numberField(fields: Schema.Schema.Type<typeof REVIEW_BLOCK>, key: string, fallback: number): NumberField {
  if (!Object.hasOwn(fields, key)) {
    return { valid: true, value: fallback }
  }
  const value = fields[key]
  if (typeof value === "number" && value >= REVIEW_MINIMUM && Number.isSafeInteger(value)) {
    return { valid: true, value }
  }
  return { valid: false, value: fallback }
}

function modelField(fields: Schema.Schema.Type<typeof REVIEW_BLOCK>): ModelField {
  if (!Object.hasOwn(fields, REVIEW_MODEL_KEY)) {
    return { valid: false, providerID: "", modelID: "" }
  }
  const text = textField(fields, REVIEW_MODEL_KEY)
  const slash = text.value.indexOf(REVIEW_MODEL_SEPARATOR)
  if (!text.valid || slash < REVIEW_MINIMUM || slash === text.value.length - REVIEW_MINIMUM) {
    return { valid: false, providerID: "", modelID: "" }
  }
  return {
    valid: true,
    providerID: text.value.slice(0, slash),
    modelID: text.value.slice(slash + REVIEW_MINIMUM),
  }
}
