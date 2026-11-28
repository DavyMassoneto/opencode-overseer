import { Option, Schema } from "effect"
import { type JudgeAnswer, type JudgeFailureCategory, type ReviewModel } from "#vigia/modules"
import { type OpenCodeHost } from "../types"
import {
  CATEGORY_AUTHENTICATION_FAILURE,
  CATEGORY_MODEL_NOT_FOUND,
  CATEGORY_TRANSPORT_FAILURE,
  GATE_ALLOWED,
  GATE_PENDING,
  GATE_WAITING,
  HOST_MODEL_NOT_FOUND,
  HOST_PROVIDER_NOT_FOUND,
  HOST_PROVIDER_REQUEST,
  HOST_REASON_AUTHENTICATION,
  HOST_UNAUTHORIZED,
  HOST_UNSUPPORTED_MODEL,
  JUDGE_FAILURE,
  JUDGE_TEXT,
  MAX_MODEL_CHECKS,
} from "./constants"
import { HOST_ERROR } from "./schemas"
import { type GateWaiter, type JudgePromptRequest, type JudgeWiring, type ModelGate } from "./types"

export function createJudge(host: OpenCodeHost, model: ReviewModel): JudgeWiring {
  const gate: ModelGate = { state: GATE_PENDING, attempts: 0, waiters: [] }
  return {
    port: (request: JudgePromptRequest, signal: AbortSignal) => judgeWithGate(host, model, gate, request, signal),
    modelUpdated: () => wakeGate(gate),
  }
}

async function judgeWithGate(
  host: OpenCodeHost,
  model: ReviewModel,
  gate: ModelGate,
  request: JudgePromptRequest,
  signal: AbortSignal,
): Promise<JudgeAnswer> {
  const allowed = await gateAllows(host, model, gate, signal)
  if (allowed) {
    return generateAnswer(host, request, signal)
  }
  return { kind: JUDGE_FAILURE, category: CATEGORY_MODEL_NOT_FOUND }
}

async function gateAllows(
  host: OpenCodeHost,
  model: ReviewModel,
  gate: ModelGate,
  signal: AbortSignal,
): Promise<boolean> {
  while (gate.state !== GATE_ALLOWED && gate.attempts < MAX_MODEL_CHECKS && !signal.aborted) {
    gate.attempts += 1
    if (await modelIsListed(host, model)) {
      gate.state = GATE_ALLOWED
    } else {
      gate.state = GATE_WAITING
      await waitForUpdate(gate, signal)
    }
  }
  return gate.state === GATE_ALLOWED
}

async function modelIsListed(host: OpenCodeHost, model: ReviewModel): Promise<boolean> {
  try {
    const response = await host.model.list()
    return response.data.some((info) => info.providerID === model.providerID && info.modelID === model.modelID)
  } catch {
    return false
  }
}

function waitForUpdate(gate: ModelGate, signal: AbortSignal): Promise<void> {
  return new Promise<void>((resolve) => {
    const waiter: GateWaiter = { wake: () => resolve() }
    if (signal.aborted) {
      resolve()
    } else {
      gate.waiters.push(waiter)
      signal.addEventListener("abort", () => resolve(), { once: true })
    }
  })
}

function wakeGate(gate: ModelGate): void {
  const waiters = gate.waiters
  gate.waiters = []
  for (const waiter of waiters) {
    waiter.wake()
  }
  if (gate.state === GATE_WAITING) {
    gate.state = GATE_PENDING
  }
}

async function generateAnswer(
  host: OpenCodeHost,
  request: JudgePromptRequest,
  signal: AbortSignal,
): Promise<JudgeAnswer> {
  try {
    const model = { providerID: request.model.providerID, id: request.model.modelID }
    const output = await host.experimental.generate.text({ model, prompt: request.prompt }, { signal })
    return { kind: JUDGE_TEXT, text: output.text }
  } catch (error) {
    const decoded = Schema.decodeUnknownOption(HOST_ERROR)(error)
    const category = Option.isSome(decoded) ? categoryOf(decoded.value) : CATEGORY_TRANSPORT_FAILURE
    return { kind: JUDGE_FAILURE, category }
  }
}

function categoryOf(value: Schema.Schema.Type<typeof HOST_ERROR>): JudgeFailureCategory {
  if (value._tag === HOST_MODEL_NOT_FOUND || value._tag === HOST_PROVIDER_NOT_FOUND) {
    return CATEGORY_MODEL_NOT_FOUND
  }
  if (value._tag === HOST_UNSUPPORTED_MODEL) {
    return CATEGORY_MODEL_NOT_FOUND
  }
  if (value._tag === HOST_UNAUTHORIZED) {
    return CATEGORY_AUTHENTICATION_FAILURE
  }
  if (value._tag === HOST_PROVIDER_REQUEST && value.reason === HOST_REASON_AUTHENTICATION) {
    return CATEGORY_AUTHENTICATION_FAILURE
  }
  return CATEGORY_TRANSPORT_FAILURE
}
