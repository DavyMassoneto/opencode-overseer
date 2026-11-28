import { Schema } from "effect"

const ASSISTANT_TEXT_EVENT = Schema.Struct({
  kind: Schema.Literal("assistant-text"),
  messageID: Schema.String,
  text: Schema.String,
})

const TOOL_CALL_EVENT = Schema.Struct({
  kind: Schema.Literal("tool-call"),
  messageID: Schema.String,
  callID: Schema.String,
  tool: Schema.String,
  input: Schema.String,
  status: Schema.String,
  output: Schema.String,
})

const FAILED_STEP_EVENT = Schema.Struct({
  kind: Schema.Literal("failed-step"),
  messageID: Schema.String,
  stepID: Schema.String,
  detail: Schema.String,
})

const FOREGROUND_NOTICE_EVENT = Schema.Struct({
  kind: Schema.Literal("foreground-notice"),
  messageID: Schema.String,
  callID: Schema.String,
  text: Schema.String,
})

export const WORK_EVENT = Schema.Union([
  ASSISTANT_TEXT_EVENT,
  TOOL_CALL_EVENT,
  FAILED_STEP_EVENT,
  FOREGROUND_NOTICE_EVENT,
])

export const COLLECTED_EVENT = Schema.Struct({
  ref: Schema.String,
  event: WORK_EVENT,
})

export const CLOSED_WINDOW = Schema.Struct({
  objectiveKey: Schema.String,
  initial: Schema.String,
  latest: Schema.String,
  reason: Schema.Union([Schema.Literal("threshold"), Schema.Literal("idle"), Schema.Literal("objective")]),
  events: Schema.Array(COLLECTED_EVENT),
})

export const WINDOW_LINE = Schema.Struct({
  id: Schema.String,
  window: CLOSED_WINDOW,
})

export const COVERAGE_COUNTS = Schema.Struct({
  events: Schema.Number,
  included: Schema.Number,
  omitted: Schema.Number,
  shortened: Schema.Number,
})

export const MANIFEST_WINDOW = Schema.Struct({
  id: Schema.String,
  child: Schema.String,
  objective: Schema.String,
  finalStep: Schema.String,
  events: Schema.Number,
  toolCalls: Schema.Number,
  reason: Schema.String,
})

export const MANIFEST_SAMPLE = Schema.Struct({
  development: Schema.Array(Schema.String),
  evaluation: Schema.Array(Schema.String),
  developmentRequested: Schema.Number,
  evaluationRequested: Schema.Number,
  developmentShortfall: Schema.Number,
  evaluationShortfall: Schema.Number,
  evaluationChildren: Schema.Number,
  evaluationParents: Schema.Number,
  minimumChildren: Schema.Number,
  minimumParents: Schema.Number,
  excludedNotSelected: Schema.Number,
  overlap: Schema.Number,
})

export const MANIFEST_EPISODE = Schema.Struct({
  label: Schema.String,
  child: Schema.String,
  evidence: Schema.Array(Schema.String),
  window: Schema.NullOr(Schema.String),
  status: Schema.String,
})

export const PROJECTION_TALLY = Schema.Struct({
  messages: Schema.Number,
  projectedMessages: Schema.Number,
  messagesAfterCutoff: Schema.Number,
  syntheticMessages: Schema.Number,
  otherMessages: Schema.Number,
  parts: Schema.Number,
  projectedParts: Schema.Number,
  partsAfterCutoff: Schema.Number,
  excludedParts: Schema.Number,
  unfinishedToolParts: Schema.Number,
  unfinishedSteps: Schema.Number,
})

export const MANIFEST_COVERAGE = Schema.Struct({
  children: Schema.Number,
  parents: Schema.Number,
  events: Schema.Number,
  windows: Schema.Number,
  tally: PROJECTION_TALLY,
  unavailable: Schema.Array(Schema.String),
})

export const MANIFEST_PROMPT = Schema.Struct({
  window: Schema.String,
  maxPromptBytes: Schema.Number,
  kind: Schema.String,
  file: Schema.NullOr(Schema.String),
  hash: Schema.NullOr(Schema.String),
  coverage: COVERAGE_COUNTS,
})

export const MANIFEST = Schema.Struct({
  schemaVersion: Schema.String,
  cutoff: Schema.Number,
  thresholds: Schema.Struct({
    workTokens: Schema.Number,
    toolCalls: Schema.Number,
  }),
  maxPromptBytes: Schema.Array(Schema.Number),
  reviewModuleHash: Schema.String,
  judgeInstructionHash: Schema.String,
  windows: Schema.Array(MANIFEST_WINDOW),
  sample: MANIFEST_SAMPLE,
  episodes: Schema.Array(MANIFEST_EPISODE),
  coverage: MANIFEST_COVERAGE,
  prompts: Schema.Array(MANIFEST_PROMPT),
})

export const WINDOW_RESULT = Schema.Struct({
  window: Schema.String,
  model: Schema.String,
  maxPromptBytes: Schema.Number,
  outcome: Schema.String,
  code: Schema.NullOr(Schema.String),
  refs: Schema.Array(Schema.String),
  messageIDs: Schema.Array(Schema.String),
  reason: Schema.NullOr(Schema.String),
  latencyMs: Schema.Number,
  promptBytes: Schema.Number,
  responseBytes: Schema.Number,
})

export const ANNOTATION = Schema.Struct({
  window: Schema.String,
  model: Schema.String,
  maxPromptBytes: Schema.Number,
  label: Schema.String,
})

export const ANNOTATION_FILE = Schema.Struct({
  annotations: Schema.Array(ANNOTATION),
})
