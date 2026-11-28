import { OUTCOME_BUILT } from "../prompt"
import {
  buildReviewNotice,
  type FindingVerdict,
  findingCandidate,
  KIND_ACCEPTED,
  type NoticeTarget,
  parseVerdict,
  STATUS_FINDING,
} from "../verdict"
import { type ClosedWindow, initialWorkState, type ReviewWorkState, reduceWork } from "../work"
import {
  ACTION_ABORT_INFERENCE,
  ACTION_DELIVER_NOTICE,
  ACTION_WRITE_DIAGNOSTIC,
  CATEGORY_INVALID_OUTPUT,
  INPUT_INFERENCE_ABSTAINED,
  INPUT_INFERENCE_FAILURE,
  INPUT_INFERENCE_FINDING,
  INPUT_INFERENCE_SILENT,
  INPUT_WINDOW_CLOSED,
  INPUT_WORK,
  RESULT_FAILURE,
  RESULT_TEXT,
} from "./constants"
import { abortInference, forgetSession } from "./deletion"
import { judgeCall, promptFor } from "./judge-call"
import { initialScheduleState, withInferenceOutcome, withUnload, withWindowClosed, withWork } from "./schedule"
import { findingsOf } from "./state"
import {
  type InferenceOutcomeInput,
  type JudgeCallResult,
  type JudgeFailureCategory,
  type ReviewAction,
  type ReviewConfig,
  type ReviewObservation,
  type ReviewPorts,
  type ReviewRunConfig,
  type ReviewSession,
  type RunnerRuntime,
  type RunnerTask,
  type StartInferenceAction,
  type WindowClosedInput,
  type WorkInput,
} from "./types"

export function createRunner(ports: ReviewPorts, config: ReviewRunConfig): ReviewSession {
  const scheduleConfig: ReviewConfig = {
    thresholds: config.thresholds,
    maxNoticesPerObjective: config.maxNoticesPerObjective,
  }
  const runtime: RunnerRuntime = {
    ports,
    config,
    schedule: initialScheduleState(scheduleConfig),
    load: new AbortController(),
    calls: new Map<string, AbortController>(),
    queue: Promise.resolve(),
    stopped: false,
  }
  return {
    observe: (observation: ReviewObservation) => observe(runtime, observation),
    forget: (sessionID: string) => forgetSession(runtime, sessionID),
    stop: () => stopRunner(runtime),
  }
}

function observe(runtime: RunnerRuntime, observation: ReviewObservation): void {
  if (!runtime.stopped) {
    receive(runtime, observation)
  }
}

function receive(runtime: RunnerRuntime, observation: ReviewObservation): void {
  const child = runtime.schedule.children.get(observation.childID)
  const work = child ? child.work : initialWorkState(runtime.config.thresholds)
  const reduced = reduceWork(work, observation.event)
  const windows = reduced.windows
  const cleared: ReviewWorkState = { ...reduced, windows: [] }
  const input: WorkInput = { kind: INPUT_WORK, childID: observation.childID, work: cleared }
  const reduction = withWork(runtime.schedule, input)
  runtime.schedule = reduction.state
  enqueue(runtime, () => applyActions(runtime, reduction.actions))
  for (const window of windows) {
    enqueue(runtime, () => openWindow(runtime, observation.childID, window))
  }
}

async function openWindow(runtime: RunnerRuntime, childID: string, window: ClosedWindow): Promise<void> {
  const parentID = await runtime.ports.parent(childID)
  const input: WindowClosedInput = { kind: INPUT_WINDOW_CLOSED, childID, parentID, window }
  const reduction = withWindowClosed(runtime.schedule, input)
  runtime.schedule = reduction.state
  await applyActions(runtime, reduction.actions)
}

function enqueue(runtime: RunnerRuntime, task: RunnerTask): void {
  runtime.queue = runtime.queue.then(() => task()).catch(() => Promise.resolve())
}

async function applyActions(runtime: RunnerRuntime, actions: ReadonlyArray<ReviewAction>): Promise<void> {
  for (const action of actions) {
    await applyAction(runtime, action)
  }
}

async function applyAction(runtime: RunnerRuntime, action: ReviewAction): Promise<void> {
  if (action.kind === ACTION_ABORT_INFERENCE) {
    abortInference(runtime, action.childID)
  } else if (action.kind === ACTION_DELIVER_NOTICE) {
    await runtime.ports.delivery(action.notice)
  } else if (action.kind === ACTION_WRITE_DIAGNOSTIC) {
    runtime.ports.diagnostic(action.record)
  } else {
    runInference(runtime, action).catch(() => Promise.resolve())
  }
}

async function runInference(runtime: RunnerRuntime, action: StartInferenceAction): Promise<void> {
  const child = runtime.schedule.children.get(action.childID)
  const findings = child ? findingsOf(child.findings, action.window.objectiveKey) : []
  const instructions = runtime.ports.instructions(action.childID)
  const prompt = promptFor(runtime.config, instructions, findings, action.window)
  if (prompt.kind === OUTCOME_BUILT) {
    await judgeInference(runtime, action, prompt.prompt)
  } else {
    submitOutcome(runtime, abstained(action))
  }
}

async function judgeInference(runtime: RunnerRuntime, action: StartInferenceAction, prompt: string): Promise<void> {
  const call = new AbortController()
  runtime.calls.set(action.childID, call)
  const parentID = await runtime.ports.parent(action.childID)
  if (parentID === action.parentID) {
    const result = await judgeCall(runtime.ports.judge, runtime.config, prompt, call, runtime.load)
    if (!runtime.stopped) {
      settleResult(runtime, action, result)
    }
  } else {
    submitOutcome(runtime, abstained(action))
  }
  runtime.calls.delete(action.childID)
}

function settleResult(runtime: RunnerRuntime, action: StartInferenceAction, result: JudgeCallResult): void {
  if (result.kind === RESULT_TEXT) {
    settleVerdict(runtime, action, result.text)
  } else if (result.kind === RESULT_FAILURE) {
    submitFailure(runtime, action, result.category)
  } else {
    submitOutcome(runtime, abstained(action))
  }
}

function settleVerdict(runtime: RunnerRuntime, action: StartInferenceAction, text: string): void {
  const reading = parseVerdict(text, action.window)
  if (reading.kind !== KIND_ACCEPTED) {
    submitFailure(runtime, action, CATEGORY_INVALID_OUTPUT)
  } else if (reading.verdict.status === STATUS_FINDING) {
    submitFinding(runtime, action, reading.verdict)
  } else {
    submitOutcome(runtime, { kind: INPUT_INFERENCE_SILENT, childID: action.childID, objectiveKey: action.objectiveKey })
  }
}

function submitFinding(runtime: RunnerRuntime, action: StartInferenceAction, verdict: FindingVerdict): void {
  const candidate = findingCandidate(verdict, action.window)
  const target: NoticeTarget = {
    parentID: action.parentID,
    childID: action.childID,
    objectiveKey: action.objectiveKey,
  }
  const notice = buildReviewNotice(target, candidate)
  const input: InferenceOutcomeInput = {
    kind: INPUT_INFERENCE_FINDING,
    childID: action.childID,
    objectiveKey: action.objectiveKey,
    candidate,
    notice,
  }
  submitOutcome(runtime, input)
}

function submitFailure(runtime: RunnerRuntime, action: StartInferenceAction, category: JudgeFailureCategory): void {
  const input: InferenceOutcomeInput = {
    kind: INPUT_INFERENCE_FAILURE,
    childID: action.childID,
    objectiveKey: action.objectiveKey,
    category,
  }
  submitOutcome(runtime, input)
}

function abstained(action: StartInferenceAction): InferenceOutcomeInput {
  return { kind: INPUT_INFERENCE_ABSTAINED, childID: action.childID, objectiveKey: action.objectiveKey }
}

function submitOutcome(runtime: RunnerRuntime, input: InferenceOutcomeInput): void {
  const reduction = withInferenceOutcome(runtime.schedule, input)
  runtime.schedule = reduction.state
  enqueue(runtime, () => applyActions(runtime, reduction.actions))
}

function stopRunner(runtime: RunnerRuntime): void {
  runtime.stopped = true
  runtime.load.abort()
  for (const call of runtime.calls.values()) {
    call.abort()
  }
  runtime.calls.clear()
  runtime.schedule = withUnload(runtime.schedule).state
}
