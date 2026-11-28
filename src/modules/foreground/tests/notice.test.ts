import { expect, test } from "vitest"
import {
  buildNotice,
  CLASS_BUILD,
  CLASS_CI,
  CLASS_INSTALL,
  CLASS_SHELL,
  CLASS_WAIT,
  classifyOperation,
  NOTICE_DESCRIPTION,
  NOTICE_ID_PREFIX,
  noticeID,
  type Target,
} from "../internal"

const TARGET: Target = {
  childID: "ses_child",
  parentID: "ses_parent",
  messageID: "msg_message",
  callID: "toolu_call",
}

const OTHER: Target = { ...TARGET, callID: "toolu_other" }

test("the notice id is stable for the same call and different for another call", () => {
  expect(noticeID(TARGET)).toBe(noticeID(TARGET))
  expect(noticeID(TARGET)).not.toBe(noticeID(OTHER))
  expect(noticeID(TARGET).startsWith(NOTICE_ID_PREFIX)).toBe(true)
  expect(noticeID(TARGET).length).toBe(NOTICE_ID_PREFIX.length + 26)
})

test("the notice states the child, the elapsed seconds, the UTC time and the class", () => {
  const at = Date.UTC(2026, 10, 28, 5, 30, 0)
  const notice = buildNotice({ target: TARGET, operationClass: CLASS_SHELL, startedAt: at - 2_400, at })
  expect(notice.sessionID).toBe("ses_parent")
  expect(notice.description).toBe(NOTICE_DESCRIPTION)
  expect(notice.text).toBe("Filho ses_child: shell em primeiro plano havia 2 s às 05:30:00Z. Operação: shell.")
  expect(notice.text.length).toBeLessThanOrEqual(240)
})

test("the notice carries only the closed metadata and no command text", () => {
  const at = Date.UTC(2026, 10, 28, 5, 30, 0)
  const notice = buildNotice({ target: TARGET, operationClass: CLASS_BUILD, startedAt: at - 1_000, at })
  expect(Object.keys(notice.metadata).sort()).toEqual(["callID", "childID", "kind", "messageID", "operationClass"])
  expect(notice.text.includes("npm")).toBe(false)
})

test("a long child id is clamped to the character limit", () => {
  const at = Date.UTC(2026, 10, 28, 5, 30, 0)
  const longTarget: Target = { ...TARGET, childID: "x".repeat(400) }
  const notice = buildNotice({ target: longTarget, operationClass: CLASS_SHELL, startedAt: at - 1_000, at })
  expect(notice.text.length).toBe(240)
})

test("the operation class follows the lexical forms of the study", () => {
  expect(classifyOperation("sleep 30")).toBe(CLASS_WAIT)
  expect(classifyOperation("Start-Sleep -Seconds 5")).toBe(CLASS_WAIT)
  expect(classifyOperation("timeout /t 20")).toBe(CLASS_WAIT)
  expect(classifyOperation("gh run watch")).toBe(CLASS_CI)
  expect(classifyOperation("npm ci")).toBe(CLASS_INSTALL)
  expect(classifyOperation("winget install Git.Git")).toBe(CLASS_INSTALL)
  expect(classifyOperation("npm run build")).toBe(CLASS_BUILD)
  expect(classifyOperation("cargo test")).toBe(CLASS_BUILD)
  expect(classifyOperation("powershell -File script.ps1")).toBe(CLASS_SHELL)
})

test("a canary in the command never reaches the notice", () => {
  const canary = "CANARY-7f3a91"
  const operationClass = classifyOperation(`sleep 5 # ${canary}`)
  const at = Date.UTC(2026, 10, 28, 5, 30, 0)
  const notice = buildNotice({ target: TARGET, operationClass, startedAt: at - 5_000, at })
  expect(notice.text.includes(canary)).toBe(false)
  expect(JSON.stringify(notice.metadata).includes(canary)).toBe(false)
})
