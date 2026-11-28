import { buildPrompt, type PreviousFinding, type PromptInput, type PromptResult } from "../prompt"
import { type SentFinding } from "../verdict"
import { type ClosedWindow } from "../work"
import {
  CATEGORY_TIMEOUT,
  CATEGORY_TRANSPORT_FAILURE,
  JUDGE_DEADLINE_MS,
  RESULT_ABORTED,
  RESULT_FAILURE,
  RESULT_TEXT,
} from "./constants"
import {
  type JudgeCallResult,
  type JudgePort,
  type JudgeRequest,
  type MaybeJudgeAnswer,
  type ReviewRunConfig,
} from "./types"

export function promptFor(
  config: ReviewRunConfig,
  instructions: string,
  findings: ReadonlyArray<SentFinding>,
  window: ClosedWindow,
): PromptResult {
  const input: PromptInput = {
    window,
    instructions,
    findings: findings.map(findingOf),
    maxPromptBytes: config.maxPromptBytes,
  }
  return buildPrompt(input)
}

export function judgeCall(
  judge: JudgePort,
  config: ReviewRunConfig,
  prompt: string,
  call: AbortController,
  load: AbortController,
): Promise<JudgeCallResult> {
  const deadline = AbortSignal.timeout(JUDGE_DEADLINE_MS)
  const signal = AbortSignal.any([call.signal, load.signal, deadline])
  const request: JudgeRequest = { model: config.model, prompt }
  return racedAnswer(judge, request, signal).then(
    (answer) => answerOf(call, load, answer),
    () => rejectedAnswer(call, load, deadline),
  )
}

function racedAnswer(judge: JudgePort, request: JudgeRequest, signal: AbortSignal): Promise<MaybeJudgeAnswer> {
  return Promise.race([judge(request, signal), abortedAnswer(signal)])
}

function abortedAnswer(signal: AbortSignal): Promise<MaybeJudgeAnswer> {
  return new Promise<MaybeJudgeAnswer>((resolve) => {
    if (signal.aborted) {
      resolve(null)
    } else {
      signal.addEventListener("abort", () => resolve(null), { once: true })
    }
  })
}

function answerOf(call: AbortController, load: AbortController, answer: MaybeJudgeAnswer): JudgeCallResult {
  if (answer) {
    if (answer.kind === RESULT_FAILURE) {
      return { kind: RESULT_FAILURE, category: answer.category }
    }
    return { kind: RESULT_TEXT, text: answer.text }
  }
  return expiredAnswer(call, load)
}

function expiredAnswer(call: AbortController, load: AbortController): JudgeCallResult {
  if (call.signal.aborted || load.signal.aborted) {
    return { kind: RESULT_ABORTED }
  }
  return { kind: RESULT_FAILURE, category: CATEGORY_TIMEOUT }
}

function rejectedAnswer(call: AbortController, load: AbortController, deadline: AbortSignal): JudgeCallResult {
  if (call.signal.aborted || load.signal.aborted) {
    return { kind: RESULT_ABORTED }
  }
  if (deadline.aborted) {
    return { kind: RESULT_FAILURE, category: CATEGORY_TIMEOUT }
  }
  return { kind: RESULT_FAILURE, category: CATEGORY_TRANSPORT_FAILURE }
}

function findingOf(finding: SentFinding): PreviousFinding {
  return { code: finding.code, reason: finding.reason }
}
