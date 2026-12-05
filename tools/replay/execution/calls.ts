import { Buffer } from "node:buffer"
import { buildPrompt, type ClosedWindow, type SentFinding } from "#overseer/modules/review/public"
import {
  ERROR_PROMPT_DIVERGED,
  ERROR_PROMPT_MISSING,
  ERROR_SEPARATOR,
  ONE,
  PROMPT_KIND_BUILT,
  TEXT_ENCODING,
  ZERO,
} from "../constants"
import {
  type CallBase,
  JUDGE_DEADLINE_MS,
  type JudgeObservation,
  OUTCOME_CANNOT_JUDGE,
  OUTCOME_FINDING,
  type RunContext,
  type WindowResult,
} from "../evaluation"
import { appendResult, failureCategoryOf, plainOutcome, resultOf } from "../outcomes"
import { type ManifestWindow } from "../types"
import { familyOf, pushFinding } from "./plan"

export async function executePending(
  context: RunContext,
  pending: ReadonlyArray<ManifestWindow>,
): Promise<ReadonlyArray<WindowResult>> {
  const queue: Array<ManifestWindow> = [...pending]
  const families = new Map<string, string>()
  for (const window of pending) {
    families.set(window.id, familyOf(window))
  }
  const inFlight = new Map<string, Promise<WindowResult>>()
  const produced: Array<WindowResult> = []
  while (queue.length > ZERO || inFlight.size > ZERO) {
    fillSlots(context, queue, inFlight)
    if (inFlight.size > ZERO) {
      const finished = await Promise.race(inFlight.values())
      const family = families.get(finished.window)
      if (family) {
        inFlight.delete(family)
      }
      produced.push(finished)
    }
  }
  return produced
}

function fillSlots(
  context: RunContext,
  queue: Array<ManifestWindow>,
  inFlight: Map<string, Promise<WindowResult>>,
): void {
  let index = ZERO
  while (index < queue.length && inFlight.size < context.concurrency) {
    const window = queue[index]
    if (window) {
      const family = familyOf(window)
      if (inFlight.has(family)) {
        index += ONE
      } else {
        queue.splice(index, ONE)
        inFlight.set(family, callWindow(context, window))
      }
    } else {
      index += ONE
    }
  }
}

function callWindow(context: RunContext, window: ManifestWindow): Promise<WindowResult> {
  const closed = context.payloads.get(window.id)
  if (!closed) {
    return Promise.reject(new Error(ERROR_PROMPT_MISSING + ERROR_SEPARATOR + window.id))
  }
  const family = familyOf(window)
  const previous = context.findings.get(family)
  const findings = previous ? previous : []
  return judgeWindow(context, window, closed, findings).then((result) => {
    appendResult(context.resultsPath, result)
    if (result.outcome === OUTCOME_FINDING) {
      pushFinding(context.findings, family, result)
    }
    return result
  })
}

async function judgeWindow(
  context: RunContext,
  window: ManifestWindow,
  closed: ClosedWindow,
  previous: ReadonlyArray<SentFinding>,
): Promise<WindowResult> {
  const rendered = buildPrompt({
    window: closed,
    findings: previous.map((finding) => ({ code: finding.code, reason: finding.reason })),
    maxPromptBytes: context.maxPromptBytes,
  })
  if (rendered.kind !== PROMPT_KIND_BUILT) {
    return plainOutcome(baseOf(context, window, ZERO, ZERO, ZERO), OUTCOME_CANNOT_JUDGE)
  }
  if (previous.length === ZERO) {
    const frozen = context.frozen.get(window.id)
    if (frozen && frozen !== rendered.prompt) {
      throw new Error(ERROR_PROMPT_DIVERGED + ERROR_SEPARATOR + window.id)
    }
  }
  return sendPrompt(context, window, closed, previous, rendered.prompt)
}

async function sendPrompt(
  context: RunContext,
  window: ManifestWindow,
  closed: ClosedWindow,
  previous: ReadonlyArray<SentFinding>,
  prompt: string,
): Promise<WindowResult> {
  const started = Date.now()
  const signal = AbortSignal.timeout(JUDGE_DEADLINE_MS)
  const promptBytes = Buffer.byteLength(prompt, TEXT_ENCODING)
  const model = { providerID: context.model.providerID, id: context.model.id }
  try {
    const answer = await context.runtime.server.client.experimental.generate.text({ model, prompt }, { signal })
    const latencyMs = Date.now() - started
    const responseBytes = Buffer.byteLength(answer.text, TEXT_ENCODING)
    const observation: JudgeObservation = {
      window: closed,
      previous,
      text: answer.text,
      base: baseOf(context, window, latencyMs, promptBytes, responseBytes),
    }
    return resultOf(observation)
  } catch (error) {
    const latencyMs = Date.now() - started
    const message = error instanceof Error ? error.message : String(JSON.stringify(error))
    const outcome = failureCategoryOf(new Error(message), signal.aborted)
    return plainOutcome(baseOf(context, window, latencyMs, promptBytes, ZERO), outcome)
  }
}

function baseOf(
  context: RunContext,
  window: ManifestWindow,
  latencyMs: number,
  promptBytes: number,
  responseBytes: number,
): CallBase {
  return {
    window: window.id,
    model: `${context.model.providerID}/${context.model.id}`,
    maxPromptBytes: context.maxPromptBytes,
    latencyMs,
    promptBytes,
    responseBytes,
  }
}
