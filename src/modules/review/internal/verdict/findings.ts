import { type ClosedWindow } from "../work"
import { DECISION_ADMIT, DECISION_CAP_REACHED, DECISION_DUPLICATE, EVIDENCE_SEPARATOR } from "./constants"
import { type FindingCandidate, type FindingDecision, type FindingVerdict, type SentFinding } from "./types"

export function findingCandidate(finding: FindingVerdict, window: ClosedWindow): FindingCandidate {
  const evidence = new Set<string>()
  for (const ref of finding.evidence) {
    const collected = window.events.find((item) => item.ref === ref)
    if (collected) {
      evidence.add(collected.event.messageID)
    }
  }
  return { code: finding.code, reason: finding.reason, evidence: [...evidence].sort() }
}

export function decideFinding(
  candidate: FindingCandidate,
  sent: ReadonlyArray<SentFinding>,
  maxNotices: number,
): FindingDecision {
  if (sent.length >= maxNotices) {
    return DECISION_CAP_REACHED
  }
  const key = evidenceKey(candidate.evidence)
  for (const previous of sent) {
    if (previous.code === candidate.code && evidenceKey(previous.evidence) === key) {
      return DECISION_DUPLICATE
    }
  }
  return DECISION_ADMIT
}

export function sentFinding(candidate: FindingCandidate, noticeID: string): SentFinding {
  return { code: candidate.code, reason: candidate.reason, evidence: candidate.evidence, noticeID }
}

function evidenceKey(evidence: ReadonlyArray<string>): string {
  return evidence.join(EVIDENCE_SEPARATOR)
}
