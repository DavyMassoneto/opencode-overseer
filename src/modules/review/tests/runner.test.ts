import { expect, test } from "vitest"
import {
  type DiagnosticRecord,
  type JudgeAnswer,
  type JudgeRequest,
  type ReviewEvent,
  type ReviewNotice,
  type ReviewPorts,
} from "../internal"
import { createReview, type ReviewOptions } from "../public"

const CHILD_ID = "ses_child-forget"
const PARENT_ID = "ses_parent-forget"
const OBJECTIVE_KEY = "msg_objective-forget"
const MESSAGE_ID = "msg_message-forget"
const INSTRUCTION_TEXT = "Regras do filho: responda em uma linha."

const OPTIONS: ReviewOptions = {
  model: { providerID: "provider", modelID: "model" },
  workTokens: 1_000_000,
  toolCalls: 1,
  maxPromptBytes: 16_384,
  maxNoticesPerObjective: 3,
}

interface Recorder {
  judgeCalls: number
  delivered: Array<ReviewNotice>
  diagnostics: Array<DiagnosticRecord>
  aborted: boolean
}

interface Gate {
  promise: Promise<void>
  resolve(): void
}

type Settle = () => void

function gate(): Gate {
  let settle: Settle = doNothing
  const promise = new Promise<void>((resolved) => {
    settle = resolved
  })
  return { promise, resolve: () => settle() }
}

function doNothing(): void {}

function timeoutAfter(promise: Promise<void>, label: string, milliseconds: number): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} did not happen in ${milliseconds} ms.`)), milliseconds)
    promise.then(
      () => {
        clearTimeout(timer)
        resolve()
      },
      (error: Error) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

function recordedPorts(recorder: Recorder, called: Gate, aborted: Gate): ReviewPorts {
  return {
    judge: (_request: JudgeRequest, signal: AbortSignal) => {
      recorder.judgeCalls += 1
      signal.addEventListener("abort", () => {
        recorder.aborted = true
        aborted.resolve()
      })
      called.resolve()
      return new Promise<JudgeAnswer>(() => {})
    },
    delivery: async (notice: ReviewNotice) => {
      recorder.delivered.push(notice)
    },
    parent: async (_childID: string) => PARENT_ID,
    instructions: (_childID: string) => "",
    diagnostic: (record: DiagnosticRecord) => {
      recorder.diagnostics.push(record)
    },
  }
}

function observe(review: ReturnType<typeof createReview>, event: ReviewEvent): void {
  review.observe({ childID: CHILD_ID, event })
}

test("forget of the child aborts its inference and delivers nothing", async () => {
  const recorder: Recorder = { judgeCalls: 0, delivered: [], diagnostics: [], aborted: false }
  const called = gate()
  const aborted = gate()
  const review = createReview(OPTIONS, recordedPorts(recorder, called, aborted))
  observe(review, { kind: "inbox-enqueued", inboxID: "inbox-forget", source: "user", text: "delegation" })
  observe(review, { kind: "inbox-delivered", inboxID: "inbox-forget", messageID: OBJECTIVE_KEY })
  observe(review, {
    kind: "tool-finished",
    messageID: MESSAGE_ID,
    callID: "call-forget",
    tool: "shell",
    input: "{}",
    status: "completed",
    output: "ok",
  })
  observe(review, {
    kind: "step-ended",
    stepID: "step-forget",
    messageID: MESSAGE_ID,
    tokens: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 },
  })
  await timeoutAfter(called.promise, "the judge call", 5_000)
  review.forget(CHILD_ID)
  await timeoutAfter(aborted.promise, "the abort of the inference", 5_000)
  expect(recorder.judgeCalls).toBe(1)
  expect(recorder.aborted).toBe(true)
  expect(recorder.delivered).toHaveLength(0)
  expect(recorder.diagnostics).toHaveLength(0)
  review.stop()
})

test("the instructions captured for the child appear in the prompt of its window", async () => {
  const called = gate()
  let prompt = ""
  const ports: ReviewPorts = {
    judge: (request: JudgeRequest, _signal: AbortSignal) => {
      prompt = request.prompt
      called.resolve()
      return new Promise<JudgeAnswer>(() => {})
    },
    delivery: async (_notice: ReviewNotice) => {},
    parent: async (_childID: string) => PARENT_ID,
    instructions: (_childID: string) => INSTRUCTION_TEXT,
    diagnostic: (_record: DiagnosticRecord) => {},
  }
  const review = createReview(OPTIONS, ports)
  observe(review, { kind: "inbox-enqueued", inboxID: "inbox-instructions", source: "user", text: "delegation" })
  observe(review, { kind: "inbox-delivered", inboxID: "inbox-instructions", messageID: OBJECTIVE_KEY })
  observe(review, {
    kind: "tool-finished",
    messageID: MESSAGE_ID,
    callID: "call-instructions",
    tool: "shell",
    input: "{}",
    status: "completed",
    output: "ok",
  })
  observe(review, {
    kind: "step-ended",
    stepID: "step-instructions",
    messageID: MESSAGE_ID,
    tokens: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 },
  })
  await timeoutAfter(called.promise, "the judge call", 5_000)
  expect(prompt).toContain(INSTRUCTION_TEXT)
  review.stop()
})
