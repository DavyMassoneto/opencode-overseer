export const DEFAULT_THRESHOLD_SECONDS = 120

export const FOREGROUND_KEY = "foreground"

export const ENABLED_KEY = "enabled"

export const THRESHOLD_SECONDS_KEY = "thresholdSeconds"

export const REASON_INVALID_OPTIONS = "foreground options are not valid"

export const REASON_INVALID_THRESHOLD = "foreground.thresholdSeconds is out of range"

export const REASON_DISABLED = "foreground.enabled is false"

export const REVIEW_KEY = "review"

export const REVIEW_ENABLED_KEY = "enabled"

export const REVIEW_MODEL_KEY = "model"

export const REVIEW_WORK_TOKENS_KEY = "workTokens"

export const REVIEW_TOOL_CALLS_KEY = "toolCalls"

export const REVIEW_MAX_PROMPT_BYTES_KEY = "maxPromptBytes"

export const REVIEW_MAX_NOTICES_KEY = "maxNoticesPerObjective"

export const REVIEW_KEYS: ReadonlySet<string> = new Set([
  REVIEW_ENABLED_KEY,
  REVIEW_MODEL_KEY,
  REVIEW_WORK_TOKENS_KEY,
  REVIEW_TOOL_CALLS_KEY,
  REVIEW_MAX_PROMPT_BYTES_KEY,
  REVIEW_MAX_NOTICES_KEY,
])

export const DEFAULT_WORK_TOKENS = 40_000

export const DEFAULT_TOOL_CALLS = 80

export const DEFAULT_MAX_PROMPT_BYTES = 16_384

export const DEFAULT_MAX_NOTICES_PER_OBJECTIVE = 3

export const REASON_REVIEW_INVALID = "the block is not a valid object"

export const REASON_REVIEW_UNKNOWN_KEY = "unknown key"

export const REVIEW_MINIMUM = 1

export const REVIEW_MODEL_SEPARATOR = "/"

export const REASON_REVIEW_MODEL_MISSING = "review.model is not set"

export const REASON_REVIEW_MODEL_MALFORMED = "review.model is not providerID/modelID"

export const REASON_REVIEW_ENABLED_FALSE = "review.enabled is false"

export const REASON_REVIEW_VALUE = "the value is out of range"

export const REASON_REVIEW_TYPE = "the value has the wrong type"
