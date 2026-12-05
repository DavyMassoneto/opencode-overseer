import { createReview, type DiagnosticRecord, type ReviewNotice } from "#overseer/modules"
import { SYNTHETIC_DELIVERY, SYNTHETIC_RESUME } from "../constants"
import { type ReviewOptionsValues } from "../options"
import { readParentID } from "../session-target"
import { type OpenCodeHost, type PluginEvent } from "../types"
import { DIAGNOSTIC_OPTIONS_KIND, DIAGNOSTIC_PREFIX, EMPTY_TEXT } from "./constants"
import { registerContextHook } from "./context-observer"
import { createJudge } from "./generate-text"
import { idleOf, initialInbox } from "./inbox"
import { consumeReviewEvent } from "./normalize-review-event"
import { type LivenessCheck, type ReviewEventSink, type ReviewInbox, type ReviewIntegration } from "./types"

export function createReviewIntegration(
  host: OpenCodeHost,
  options: ReviewOptionsValues,
  live: LivenessCheck,
): ReviewIntegration {
  const judge = createJudge(host, options.model)
  const inbox = initialInbox()
  const session = createReview(
    {
      model: options.model,
      workTokens: options.workTokens,
      toolCalls: options.toolCalls,
      maxPromptBytes: options.maxPromptBytes,
      maxNoticesPerObjective: options.maxNoticesPerObjective,
    },
    {
      judge: judge.port,
      delivery: (notice: ReviewNotice) => deliverReviewNoticeWhenLive(host, live, notice),
      parent: (childID: string) => readParentID(host, childID),
      instructions: (childID: string) => instructionsOf(inbox, childID),
      diagnostic: (record: DiagnosticRecord) => writeDiagnostic(record),
    },
  )
  const sink: ReviewEventSink = {
    consume: (event: PluginEvent, directory: string) => consumeReviewEvent(session, inbox, judge, event, directory),
    idle: (sessionID: string) => idleOf(session, inbox, sessionID),
  }
  return {
    session,
    sink,
    register: () => registerContextHook(host, inbox),
  }
}

function deliverReviewNoticeWhenLive(host: OpenCodeHost, live: LivenessCheck, notice: ReviewNotice): Promise<void> {
  if (!live()) {
    return Promise.resolve()
  }
  return deliverReviewNotice(host, notice)
}

async function deliverReviewNotice(host: OpenCodeHost, notice: ReviewNotice): Promise<void> {
  await host.session.synthetic({
    sessionID: notice.sessionID,
    id: notice.id,
    text: notice.text,
    description: notice.description,
    metadata: {
      kind: notice.metadata.kind,
      childID: notice.metadata.childID,
      objectiveKey: notice.metadata.objectiveKey,
      code: notice.metadata.code,
      evidence: [...notice.metadata.evidence],
    },
    delivery: SYNTHETIC_DELIVERY,
    resume: SYNTHETIC_RESUME,
  })
}

function writeDiagnostic(record: DiagnosticRecord): void {
  console.warn(`${DIAGNOSTIC_PREFIX}${record.kind}: ${record.message}`)
}

function instructionsOf(inbox: ReviewInbox, sessionID: string): string {
  const text = inbox.instructions.get(sessionID)
  if (typeof text === "string") {
    return text
  }
  return EMPTY_TEXT
}

export function reportOptionsDiagnostic(key: string, reason: string): void {
  writeDiagnostic({ kind: DIAGNOSTIC_OPTIONS_KIND, category: key, message: `${key}: ${reason}` })
}
