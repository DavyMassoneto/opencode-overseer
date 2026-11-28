import {
  type CollectedEvent,
  WORK_ASSISTANT_TEXT,
  WORK_FAILED_STEP,
  WORK_FOREGROUND_NOTICE,
  WORK_TOOL_CALL,
} from "../work"
import {
  BODY_FIELD_COUNT,
  EMPTY_TEXT,
  EVIDENCE_OBSERVED,
  EVIDENCE_SAID,
  INSTRUCTIONS_MAX_BYTES,
  MINIMUM_INCLUDED_EVENTS,
  OUTCOME_BUILT,
  PROMPT_PREFIX,
  PROMPT_ZERO_COUNT,
  STEP_ONE,
  TOOL_CALL_FIELD_COUNT,
} from "./constants"
import { redactSecrets } from "./redact"
import {
  basePayloadBytes,
  clipToEscapedBytes,
  fieldBudget,
  maximumSampleCount,
  payloadOf,
  sampledIndexes,
  sampleSum,
  splitBody,
  unjudgeable,
  utf8Bytes,
} from "./select"
import {
  type BuiltPrompt,
  type PayloadParts,
  type PreparedEvent,
  type PreviousFinding,
  type PromptCoverage,
  type PromptEventRecord,
  type PromptInput,
  type PromptResult,
  type RecordedEvent,
} from "./types"

export function prepareEvent(collected: CollectedEvent): PreparedEvent {
  const event = collected.event
  const base: PreparedEvent = {
    ref: collected.ref,
    kind: event.kind,
    evidence: event.kind === WORK_ASSISTANT_TEXT ? EVIDENCE_SAID : EVIDENCE_OBSERVED,
    messageID: event.messageID,
    tool: EMPTY_TEXT,
    input: EMPTY_TEXT,
    status: EMPTY_TEXT,
    callID: EMPTY_TEXT,
    body: EMPTY_TEXT,
  }
  switch (event.kind) {
    case WORK_TOOL_CALL:
      return {
        ...base,
        tool: event.tool,
        input: redactSecrets(event.input),
        status: event.status,
        body: redactSecrets(event.output),
      }
    case WORK_ASSISTANT_TEXT:
      return { ...base, body: redactSecrets(event.text) }
    case WORK_FAILED_STEP:
      return { ...base, body: redactSecrets(event.detail) }
    case WORK_FOREGROUND_NOTICE:
      return { ...base, callID: event.callID, body: redactSecrets(event.text) }
  }
}

export function recordOf(event: PreparedEvent, budget: number): RecordedEvent {
  const record: PromptEventRecord = {
    ref: event.ref,
    kind: event.kind,
    evidence: event.evidence,
    messageID: event.messageID,
  }
  if (event.tool.length > PROMPT_ZERO_COUNT) {
    record.tool = event.tool
  }
  if (event.status.length > PROMPT_ZERO_COUNT) {
    record.status = event.status
  }
  if (event.callID.length > PROMPT_ZERO_COUNT) {
    record.callID = event.callID
  }
  const input = clipToEscapedBytes(event.input, budget)
  if (input.length > PROMPT_ZERO_COUNT) {
    record.input = input
  }
  const body = splitBody(event.body, budget)
  if (body.head.length > PROMPT_ZERO_COUNT) {
    record.head = body.head
  }
  if (body.tail.length > PROMPT_ZERO_COUNT) {
    record.tail = body.tail
  }
  return { record, truncated: body.truncated || input.length < event.input.length }
}

function instructionsOf(input: PromptInput): string {
  const instructions = input.instructions
  if (typeof instructions !== "string") {
    return EMPTY_TEXT
  }
  return clipToEscapedBytes(redactSecrets(instructions), INSTRUCTIONS_MAX_BYTES)
}

function findingOf(finding: PreviousFinding): PreviousFinding {
  return { code: redactSecrets(finding.code), reason: redactSecrets(finding.reason) }
}

function partsOf(input: PromptInput): PayloadParts {
  const window = input.window
  return {
    objective: { initial: redactSecrets(window.initial), latest: redactSecrets(window.latest) },
    instructions: instructionsOf(input),
    previousFindings: input.findings.map(findingOf),
  }
}

function pickEvents(
  events: ReadonlyArray<PreparedEvent>,
  indexes: ReadonlyArray<number>,
): ReadonlyArray<PreparedEvent> {
  const picked: Array<PreparedEvent> = []
  for (const index of indexes) {
    const event = events[index]
    if (event) {
      picked.push(event)
    }
  }
  return picked
}

function fieldsOf(events: ReadonlyArray<PreparedEvent>): number {
  let total = PROMPT_ZERO_COUNT
  for (const event of events) {
    if (event.kind === WORK_TOOL_CALL) {
      total += TOOL_CALL_FIELD_COUNT
    } else {
      total += BODY_FIELD_COUNT
    }
  }
  return total
}

function shortenedOf(recorded: ReadonlyArray<RecordedEvent>): number {
  let shortened = PROMPT_ZERO_COUNT
  for (const item of recorded) {
    if (item.truncated) {
      shortened += STEP_ONE
    }
  }
  return shortened
}

function assemble(
  parts: PayloadParts,
  events: ReadonlyArray<PreparedEvent>,
  sizes: ReadonlyArray<number>,
  count: number,
  eventBytes: number,
): BuiltPrompt {
  const indexes = sampledIndexes(events.length, count)
  const picked = pickEvents(events, indexes)
  const available = eventBytes - sampleSum(sizes, indexes) - (count - STEP_ONE)
  const budget = fieldBudget(available, fieldsOf(picked))
  const recorded = picked.map((event) => recordOf(event, budget))
  const coverage: PromptCoverage = {
    events: events.length,
    included: count,
    omitted: events.length - count,
    shortened: shortenedOf(recorded),
  }
  const payload = payloadOf(
    parts,
    recorded.map((item) => item.record),
    coverage,
  )
  return {
    kind: OUTCOME_BUILT,
    prompt: PROMPT_PREFIX + JSON.stringify(payload),
    coverage,
    references: picked.map((event) => ({ ref: event.ref, messageID: event.messageID })),
  }
}

export function buildPrompt(input: PromptInput): PromptResult {
  const events = input.window.events.map(prepareEvent)
  const parts = partsOf(input)
  const eventBytes = input.maxPromptBytes - utf8Bytes(PROMPT_PREFIX) - basePayloadBytes(parts, events.length)
  if (eventBytes <= PROMPT_ZERO_COUNT) {
    return unjudgeable(events.length)
  }
  const sizes = events.map((event) => utf8Bytes(JSON.stringify(recordOf(event, PROMPT_ZERO_COUNT).record)))
  const count = maximumSampleCount(sizes, eventBytes)
  if (count < MINIMUM_INCLUDED_EVENTS) {
    return unjudgeable(events.length)
  }
  return assemble(parts, events, sizes, count, eventBytes)
}
