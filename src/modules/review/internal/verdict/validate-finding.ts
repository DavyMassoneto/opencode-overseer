import { type ClosedWindow } from "../work"
import {
  CARRIAGE_RETURN,
  CATEGORY_EVIDENCE_COUNT,
  CATEGORY_EVIDENCE_REPEATED,
  CATEGORY_FABRICATED_REFERENCE,
  CATEGORY_MISSING_KEY,
  CATEGORY_REASON_LENGTH,
  CATEGORY_REASON_LINE,
  CATEGORY_REPEAT_EVIDENCE,
  CATEGORY_UNKNOWN_CODE,
  CODE_CONSTRAINT,
  CODE_REPEAT,
  CODE_SCOPE,
  CODE_VERIFICATION,
  KIND_ACCEPTED,
  KIND_REJECTED,
  NEW_LINE,
  REASON_MAX_CHARACTERS,
  REPEAT_MIN_EVIDENCE,
  STATUS_FINDING,
  VERDICT_MAX_EVIDENCE,
  VERDICT_MIN_EVIDENCE,
} from "./constants"
import {
  type InvalidCategory,
  type MaybeFindingCode,
  type MaybeString,
  type RejectedReading,
  type Verdict,
  type VerdictReading,
} from "./types"

export function rejectedReading(category: InvalidCategory): RejectedReading {
  return { kind: KIND_REJECTED, category }
}

export function validatedFinding(code?: string, evidence?: ReadonlyArray<string>, reason?: string): VerdictReading {
  if (typeof code !== "string" || typeof reason !== "string" || !evidence) {
    return rejectedReading(CATEGORY_MISSING_KEY)
  }
  const findingCode = findingCodeOf(code)
  if (!findingCode) {
    return rejectedReading(CATEGORY_UNKNOWN_CODE)
  }
  if (evidence.length < VERDICT_MIN_EVIDENCE || evidence.length > VERDICT_MAX_EVIDENCE) {
    return rejectedReading(CATEGORY_EVIDENCE_COUNT)
  }
  if (new Set(evidence).size !== evidence.length) {
    return rejectedReading(CATEGORY_EVIDENCE_REPEATED)
  }
  if (reason.includes(NEW_LINE) || reason.includes(CARRIAGE_RETURN)) {
    return rejectedReading(CATEGORY_REASON_LINE)
  }
  if (reason.length > REASON_MAX_CHARACTERS) {
    return rejectedReading(CATEGORY_REASON_LENGTH)
  }
  return { kind: KIND_ACCEPTED, verdict: { status: STATUS_FINDING, code: findingCode, evidence, reason } }
}

function findingCodeOf(value: string): MaybeFindingCode {
  switch (value) {
    case CODE_SCOPE:
      return CODE_SCOPE
    case CODE_CONSTRAINT:
      return CODE_CONSTRAINT
    case CODE_REPEAT:
      return CODE_REPEAT
    case CODE_VERIFICATION:
      return CODE_VERIFICATION
  }
  return null
}

export function checkWindow(verdict: Verdict, window: ClosedWindow): VerdictReading {
  if (verdict.status !== STATUS_FINDING) {
    return { kind: KIND_ACCEPTED, verdict }
  }
  const fabricated = fabricatedReference(verdict.evidence, window)
  if (fabricated) {
    return rejectedReading(CATEGORY_FABRICATED_REFERENCE)
  }
  if (verdict.code === CODE_REPEAT && verdict.evidence.length < REPEAT_MIN_EVIDENCE) {
    return rejectedReading(CATEGORY_REPEAT_EVIDENCE)
  }
  return { kind: KIND_ACCEPTED, verdict }
}

function fabricatedReference(evidence: ReadonlyArray<string>, window: ClosedWindow): MaybeString {
  for (const ref of evidence) {
    if (!window.events.some((item) => item.ref === ref)) {
      return ref
    }
  }
  return null
}
