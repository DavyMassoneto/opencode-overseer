import { Buffer } from "node:buffer"
import { Schema } from "effect"
import { type ClosedWindow } from "../work"
import {
  CATEGORY_DUPLICATE_KEY,
  CATEGORY_ESCAPED_KEY,
  CATEGORY_EXCESS_KEY,
  CATEGORY_INPUT_BYTES,
  CATEGORY_MISSING_KEY,
  CATEGORY_SURROUNDING_TEXT,
  CATEGORY_UNKNOWN_STATUS,
  CATEGORY_UNREADABLE_OUTPUT,
  CATEGORY_WRONG_TYPE,
  CLOSING_BRACE,
  CLOSING_BRACKET,
  COLON,
  ESCAPE_MARK,
  FINDING_KEYS,
  KEY_DEPTH,
  KEY_SCAN_COMPLETE,
  KEY_SCAN_UNREADABLE,
  KEY_TOKEN_PATTERN,
  KIND_ACCEPTED,
  KIND_REJECTED,
  OPENING_BRACE,
  OPENING_BRACKET,
  STATUS_CLEAR,
  STATUS_FINDING,
  STATUS_INSUFFICIENT,
  STATUS_KEYS,
  VERDICT_MAX_BYTES,
} from "./constants"
import { JUDGE_FIELDS_TEXT, JUDGE_OBJECT_TEXT } from "./schemas"
import {
  type JudgeFields,
  type KeyScan,
  type MaybeRejected,
  type MaybeString,
  type SilentVerdict,
  type VerdictReading,
} from "./types"
import { checkWindow, rejectedReading, validatedFinding } from "./validate-finding"

export function parseVerdict(text: string, window: ClosedWindow): VerdictReading {
  const reading = readVerdict(text)
  if (reading.kind === KIND_REJECTED) {
    return reading
  }
  return checkWindow(reading.verdict, window)
}

function readVerdict(text: string): VerdictReading {
  const bytes = byteReading(text)
  if (bytes) {
    return bytes
  }
  const trimmed = text.trim()
  const surrounding = surroundingReading(trimmed)
  if (surrounding) {
    return surrounding
  }
  return decodeReading(trimmed)
}

function byteReading(text: string): MaybeRejected {
  if (Buffer.byteLength(text, "utf8") > VERDICT_MAX_BYTES) {
    return rejectedReading(CATEGORY_INPUT_BYTES)
  }
  return null
}

function surroundingReading(trimmed: string): MaybeRejected {
  if (!trimmed.startsWith(OPENING_BRACE) || !trimmed.endsWith(CLOSING_BRACE)) {
    return rejectedReading(CATEGORY_SURROUNDING_TEXT)
  }
  return null
}

function decodeReading(text: string): VerdictReading {
  try {
    const fields = Schema.decodeUnknownSync(JUDGE_FIELDS_TEXT)(text)
    return verdictOf(text, fields)
  } catch {
    const unreadable = unreadableReading(text)
    if (unreadable) {
      return unreadable
    }
    return rejectedReading(CATEGORY_WRONG_TYPE)
  }
}

function unreadableReading(text: string): MaybeRejected {
  try {
    Schema.decodeUnknownSync(JUDGE_OBJECT_TEXT)(text)
    return null
  } catch {
    return rejectedReading(CATEGORY_UNREADABLE_OUTPUT)
  }
}

function verdictOf(text: string, fields: JudgeFields): VerdictReading {
  const scan = topLevelKeys(text)
  if (scan.kind === KEY_SCAN_UNREADABLE) {
    return rejectedReading(CATEGORY_ESCAPED_KEY)
  }
  const duplicate = duplicateKey(scan.keys)
  if (duplicate) {
    return rejectedReading(CATEGORY_DUPLICATE_KEY)
  }
  const status = fields.status
  if (typeof status !== "string") {
    return rejectedReading(CATEGORY_MISSING_KEY)
  }
  if (status === STATUS_CLEAR) {
    return silentReading(scan.keys, { status: STATUS_CLEAR })
  }
  if (status === STATUS_INSUFFICIENT) {
    return silentReading(scan.keys, { status: STATUS_INSUFFICIENT })
  }
  if (status === STATUS_FINDING) {
    return findingReading(scan.keys, fields)
  }
  return rejectedReading(CATEGORY_UNKNOWN_STATUS)
}

function silentReading(keys: ReadonlyArray<string>, verdict: SilentVerdict): VerdictReading {
  const excess = excessKey(keys, STATUS_KEYS)
  if (excess) {
    return rejectedReading(CATEGORY_EXCESS_KEY)
  }
  return { kind: KIND_ACCEPTED, verdict }
}

function findingReading(keys: ReadonlyArray<string>, fields: JudgeFields): VerdictReading {
  const excess = excessKey(keys, FINDING_KEYS)
  if (excess) {
    return rejectedReading(CATEGORY_EXCESS_KEY)
  }
  return validatedFinding(fields.code, fields.evidence, fields.reason)
}

function excessKey(keys: ReadonlyArray<string>, allowed: ReadonlyArray<string>): MaybeString {
  for (const key of keys) {
    if (!allowed.includes(key)) {
      return key
    }
  }
  return null
}

function duplicateKey(keys: ReadonlyArray<string>): MaybeString {
  const seen = new Set<string>()
  for (const key of keys) {
    if (seen.has(key)) {
      return key
    }
    seen.add(key)
  }
  return null
}

function topLevelKeys(text: string): KeyScan {
  const keys: string[] = []
  const tokens = text.match(KEY_TOKEN_PATTERN)
  if (!tokens) {
    return { kind: KEY_SCAN_COMPLETE, keys }
  }
  let depth = 0
  let last = ""
  for (const token of tokens) {
    depth += depthStep(token)
    if (token === COLON && depth === KEY_DEPTH) {
      if (last.includes(ESCAPE_MARK)) {
        return { kind: KEY_SCAN_UNREADABLE }
      }
      keys.push(last.slice(1, last.length - 1))
    }
    last = token
  }
  return { kind: KEY_SCAN_COMPLETE, keys }
}

function depthStep(token: string): number {
  if (token === OPENING_BRACE || token === OPENING_BRACKET) {
    return 1
  }
  if (token === CLOSING_BRACE || token === CLOSING_BRACKET) {
    return -1
  }
  return 0
}
