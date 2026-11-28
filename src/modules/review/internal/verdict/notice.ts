import { createHash } from "node:crypto"
import {
  CHARACTER_PATTERN,
  CODE_CONSTRAINT,
  CODE_REPEAT,
  CODE_SCOPE,
  CODE_VERIFICATION,
  CONTROL_DELETE_CODE,
  CONTROL_MAX_CODE,
  ESCAPE_CHARACTERS,
  ESCAPE_ENTITY_PATTERN,
  EVIDENCE_SEPARATOR,
  HASH_SEPARATOR,
  LABEL_CONSTRAINT,
  LABEL_REPEAT,
  LABEL_SCOPE,
  LABEL_VERIFICATION,
  NOTICE_DESCRIPTION,
  NOTICE_EVIDENCE_SEPARATOR,
  NOTICE_ID_LENGTH,
  NOTICE_ID_PREFIX,
  NOTICE_KIND,
  NOTICE_MAX_CHARACTERS,
  NOTICE_QUOTATION_CLOSING,
  NOTICE_QUOTATION_OPENING,
  NOTICE_TEXT_CATEGORY,
  NOTICE_TEXT_EVIDENCE,
  NOTICE_TEXT_PREFIX,
  NOTICE_TEXT_QUOTATION,
  NOTICE_TEXT_SUBJECT,
  NOTICE_TRUNCATION_MARKER,
  NOTICE_TYPE,
  NOTICE_VERSION,
  REDACTED_SECRET,
  SECRET_PATTERNS,
} from "./constants"
import {
  type FindingCandidate,
  type FindingCode,
  type NoticeTarget,
  type ReviewNotice,
  type ReviewNoticeMetadata,
} from "./types"

export function reviewNoticeID(target: NoticeTarget, candidate: FindingCandidate): string {
  const parts = [
    NOTICE_VERSION,
    NOTICE_TYPE,
    target.parentID,
    target.childID,
    target.objectiveKey,
    candidate.code,
    [...candidate.evidence].sort().join(EVIDENCE_SEPARATOR),
  ]
  const digest = createHash("sha256").update(parts.join(HASH_SEPARATOR)).digest("hex")
  return NOTICE_ID_PREFIX + digest.slice(0, NOTICE_ID_LENGTH)
}

export function buildReviewNotice(target: NoticeTarget, candidate: FindingCandidate): ReviewNotice {
  const metadata: ReviewNoticeMetadata = {
    kind: NOTICE_KIND,
    childID: target.childID,
    objectiveKey: target.objectiveKey,
    code: candidate.code,
    evidence: candidate.evidence,
  }
  return {
    sessionID: target.parentID,
    id: reviewNoticeID(target, candidate),
    description: NOTICE_DESCRIPTION,
    text: noticeText(target, candidate),
    metadata,
  }
}

function noticeText(target: NoticeTarget, candidate: FindingCandidate): string {
  const head = [
    NOTICE_TEXT_PREFIX,
    NOTICE_TEXT_SUBJECT,
    target.childID,
    NOTICE_TEXT_CATEGORY,
    codeLabel(candidate.code),
    NOTICE_TEXT_EVIDENCE,
    candidate.evidence.join(NOTICE_EVIDENCE_SEPARATOR),
    NOTICE_TEXT_QUOTATION,
    NOTICE_QUOTATION_OPENING,
  ].join("")
  const budget = NOTICE_MAX_CHARACTERS - head.length - NOTICE_QUOTATION_CLOSING.length
  return head + shortenQuotation(escapeQuotation(candidate.reason), budget) + NOTICE_QUOTATION_CLOSING
}

function codeLabel(code: FindingCode): string {
  switch (code) {
    case CODE_SCOPE:
      return LABEL_SCOPE
    case CODE_CONSTRAINT:
      return LABEL_CONSTRAINT
    case CODE_REPEAT:
      return LABEL_REPEAT
    case CODE_VERIFICATION:
      return LABEL_VERIFICATION
  }
}

function escapeQuotation(reason: string): string {
  return redactSecrets(reason).replace(CHARACTER_PATTERN, escapeCharacter)
}

function escapeCharacter(character: string): string {
  const code = character.charCodeAt(0)
  if (code <= CONTROL_MAX_CODE || code === CONTROL_DELETE_CODE || ESCAPE_CHARACTERS.includes(character)) {
    return `&#${String(code)};`
  }
  return character
}

function redactSecrets(reason: string): string {
  let redacted = reason
  for (const pattern of SECRET_PATTERNS) {
    redacted = redacted.replace(pattern, REDACTED_SECRET)
  }
  return redacted
}

function shortenQuotation(quotation: string, budget: number): string {
  if (quotation.length <= budget) {
    return quotation
  }
  const limit = budget - NOTICE_TRUNCATION_MARKER.length
  if (limit <= 0) {
    return ""
  }
  const cut = safeCut(quotation, limit)
  return quotation.slice(0, cut) + NOTICE_TRUNCATION_MARKER
}

function safeCut(quotation: string, limit: number): number {
  const ampersand = quotation.lastIndexOf("&", limit - 1)
  if (ampersand < 0) {
    return limit
  }
  const tail = quotation.slice(ampersand, limit)
  if (!ESCAPE_ENTITY_PATTERN.test(tail)) {
    return limit
  }
  return ampersand
}
