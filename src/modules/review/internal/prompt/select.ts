import { Buffer } from "node:buffer"
import {
  EMPTY_TEXT,
  HEAD_TAIL_DIVISOR,
  JSON_QUOTE_BYTES,
  OUTCOME_CANNOT_JUDGE,
  PROMPT_ZERO_COUNT,
  STEP_ONE,
  WIDEST_DIGIT,
} from "./constants"
import {
  type BodySplit,
  type PayloadParts,
  type PromptCoverage,
  type PromptEventRecord,
  type PromptPayload,
  type UnjudgeableWindow,
} from "./types"

export function utf8Bytes(text: string): number {
  return Buffer.byteLength(text, "utf8")
}

export function escapedBytes(text: string): number {
  return utf8Bytes(JSON.stringify(text)) - JSON_QUOTE_BYTES
}

function countFitting(points: ReadonlyArray<string>, budget: number): number {
  let used = PROMPT_ZERO_COUNT
  let count = PROMPT_ZERO_COUNT
  for (const point of points) {
    const cost = escapedBytes(point)
    if (used + cost > budget) {
      break
    }
    used += cost
    count += STEP_ONE
  }
  return count
}

export function splitBody(text: string, budget: number): BodySplit {
  if (escapedBytes(text) <= budget) {
    return { head: text, tail: EMPTY_TEXT, truncated: false }
  }
  const points = Array.from(text)
  const share = Math.floor(budget / HEAD_TAIL_DIVISOR)
  const head = countFitting(points, share)
  const tail = countFitting(points.toReversed(), budget - share)
  return {
    head: points.slice(PROMPT_ZERO_COUNT, head).join(EMPTY_TEXT),
    tail: points.slice(points.length - tail).join(EMPTY_TEXT),
    truncated: true,
  }
}

export function clipToEscapedBytes(text: string, budget: number): string {
  if (escapedBytes(text) <= budget) {
    return text
  }
  const points = Array.from(text)
  return points.slice(PROMPT_ZERO_COUNT, countFitting(points, budget)).join(EMPTY_TEXT)
}

export function widestCount(total: number): number {
  return Number(WIDEST_DIGIT.repeat(String(total).length))
}

export function sampledIndexes(total: number, count: number): ReadonlyArray<number> {
  const indexes: Array<number> = []
  for (let position = PROMPT_ZERO_COUNT; position < count; position += STEP_ONE) {
    indexes.push(Math.floor((position * total) / count))
  }
  return indexes
}

export function sampleSum(sizes: ReadonlyArray<number>, indexes: ReadonlyArray<number>): number {
  let sum = PROMPT_ZERO_COUNT
  for (const index of indexes) {
    const size = sizes[index]
    if (typeof size === "number") {
      sum += size
    }
  }
  return sum
}

export function maximumSampleCount(sizes: ReadonlyArray<number>, eventBytes: number): number {
  for (let count = sizes.length; count > PROMPT_ZERO_COUNT; count -= STEP_ONE) {
    const used = sampleSum(sizes, sampledIndexes(sizes.length, count)) + count - STEP_ONE
    if (used <= eventBytes) {
      return count
    }
  }
  return PROMPT_ZERO_COUNT
}

export function fieldBudget(available: number, fieldCount: number): number {
  if (available <= PROMPT_ZERO_COUNT) {
    return PROMPT_ZERO_COUNT
  }
  if (fieldCount <= PROMPT_ZERO_COUNT) {
    return PROMPT_ZERO_COUNT
  }
  return Math.floor(available / fieldCount)
}

export function payloadOf(
  parts: PayloadParts,
  events: ReadonlyArray<PromptEventRecord>,
  coverage: PromptCoverage,
): PromptPayload {
  if (parts.instructions.length > PROMPT_ZERO_COUNT) {
    return {
      objective: parts.objective,
      "instructions the child received": parts.instructions,
      events,
      coverage,
      previousFindings: parts.previousFindings,
    }
  }
  return { objective: parts.objective, events, coverage, previousFindings: parts.previousFindings }
}

export function basePayloadBytes(parts: PayloadParts, total: number): number {
  const widest = widestCount(total)
  const coverage: PromptCoverage = {
    events: total,
    included: widest,
    omitted: widest,
    shortened: widest,
  }
  return utf8Bytes(JSON.stringify(payloadOf(parts, [], coverage)))
}

export function unjudgeable(total: number): UnjudgeableWindow {
  const coverage: PromptCoverage = {
    events: total,
    included: PROMPT_ZERO_COUNT,
    omitted: total,
    shortened: PROMPT_ZERO_COUNT,
  }
  return { kind: OUTCOME_CANNOT_JUDGE, coverage }
}
