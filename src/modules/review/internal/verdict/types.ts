import { type JUDGE_FIELDS } from "./schemas"

export type JudgeFields = typeof JUDGE_FIELDS.Type

export type MaybeString = string | null

export type FindingCode = "scope" | "constraint" | "repeat" | "verification"

export type MaybeFindingCode = FindingCode | null

export type VerdictStatus = "clear" | "insufficient" | "finding"

export type InvalidCategory =
  | "input-over-bytes"
  | "surrounding-text"
  | "unreadable-output"
  | "escaped-key"
  | "duplicate-key"
  | "excess-key"
  | "missing-key"
  | "unknown-status"
  | "unknown-code"
  | "wrong-type"
  | "evidence-count"
  | "evidence-repeated"
  | "reason-line"
  | "reason-length"
  | "fabricated-reference"
  | "repeat-evidence"

export interface ClearVerdict {
  status: "clear"
}

export interface InsufficientVerdict {
  status: "insufficient"
}

export interface FindingVerdict {
  status: "finding"
  code: FindingCode
  evidence: ReadonlyArray<string>
  reason: string
}

export type SilentVerdict = ClearVerdict | InsufficientVerdict

export type Verdict = SilentVerdict | FindingVerdict

export interface AcceptedReading {
  kind: "accepted"
  verdict: Verdict
}

export interface RejectedReading {
  kind: "rejected"
  category: InvalidCategory
}

export type VerdictReading = AcceptedReading | RejectedReading

export type MaybeRejected = RejectedReading | null

export interface ScanComplete {
  kind: "complete"
  keys: ReadonlyArray<string>
}

export interface ScanUnreadable {
  kind: "unreadable"
}

export type KeyScan = ScanComplete | ScanUnreadable

export interface FindingCandidate {
  code: FindingCode
  reason: string
  evidence: ReadonlyArray<string>
}

export interface SentFinding {
  code: FindingCode
  reason: string
  evidence: ReadonlyArray<string>
  noticeID: string
}

export type FindingDecision = "admit" | "duplicate" | "cap-reached"

export interface NoticeTarget {
  parentID: string
  childID: string
  objectiveKey: string
}

export interface ReviewNoticeMetadata {
  kind: string
  childID: string
  objectiveKey: string
  code: FindingCode
  evidence: ReadonlyArray<string>
}

export interface ReviewNotice {
  sessionID: string
  id: string
  description: string
  text: string
  metadata: ReviewNoticeMetadata
}
