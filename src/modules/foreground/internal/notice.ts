import { createHash } from "node:crypto"
import {
  NOTICE_DESCRIPTION,
  NOTICE_ID_LENGTH,
  NOTICE_ID_PREFIX,
  NOTICE_KIND,
  NOTICE_MAX_CHARACTERS,
  NOTICE_TEXT_ELAPSED,
  NOTICE_TEXT_MOMENT,
  NOTICE_TEXT_OPERATION,
  NOTICE_TEXT_SUBJECT,
  NOTICE_TYPE,
  NOTICE_VERSION,
  UTC_TIME_END,
  UTC_TIME_START,
} from "./constants"
import { elapsedSeconds } from "./deadline"
import { type Notice, type NoticeInput, type NoticeMetadata, type Target } from "./types"

function hashOf(target: Target): string {
  const parts = [NOTICE_VERSION, NOTICE_TYPE, target.parentID, target.childID, target.messageID, target.callID]
  return createHash("sha256").update(parts.join("|")).digest("hex")
}

export function noticeID(target: Target): string {
  return `${NOTICE_ID_PREFIX}${hashOf(target).slice(0, NOTICE_ID_LENGTH)}`
}

function utcTime(at: number): string {
  const iso = new Date(at).toISOString()
  return `${iso.slice(UTC_TIME_START, UTC_TIME_END)}Z`
}

function clamp(text: string): string {
  if (text.length > NOTICE_MAX_CHARACTERS) {
    return text.slice(0, NOTICE_MAX_CHARACTERS)
  }
  return text
}

export function buildNotice(input: NoticeInput): Notice {
  const target = input.target
  const elapsed = String(elapsedSeconds(input.startedAt, input.at))
  const text = [
    NOTICE_TEXT_SUBJECT,
    target.childID,
    NOTICE_TEXT_ELAPSED,
    elapsed,
    NOTICE_TEXT_MOMENT,
    utcTime(input.at),
    NOTICE_TEXT_OPERATION,
    input.operationClass,
    ".",
  ].join("")
  const metadata: NoticeMetadata = {
    kind: NOTICE_KIND,
    childID: target.childID,
    messageID: target.messageID,
    callID: target.callID,
    operationClass: input.operationClass,
  }
  return {
    sessionID: target.parentID,
    id: noticeID(target),
    description: NOTICE_DESCRIPTION,
    text: clamp(text),
    metadata,
  }
}
