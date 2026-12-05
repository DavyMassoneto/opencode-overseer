import { dirname, join } from "node:path"
import { type SentFinding } from "#overseer/modules/review/public"
import { ERROR_MANIFEST_SET_EMPTY, ERROR_SEPARATOR, ZERO } from "./constants"
import {
  type JudgeRuntime,
  RESULTS_FILE_NAME,
  type RunContext,
  type RunRequest,
  type RunSummary,
  type WindowResult,
} from "./evaluation"
import { executePending, frozenPrompts, initialFindings, payloadMap, setWindowsOf } from "./execution"
import { countsOf, pendingWindows, readManifest, readResults } from "./outcomes"
import { startJudgeServer, stopJudgeServer } from "./server"

export async function runJudge(request: RunRequest): Promise<RunSummary> {
  const manifest = readManifest(request.manifestPath)
  const scratchPath = dirname(request.manifestPath)
  const windows = setWindowsOf(manifest, request.set)
  if (windows.length === ZERO) {
    throw new Error(ERROR_MANIFEST_SET_EMPTY + ERROR_SEPARATOR + request.set)
  }
  const resultsPath = join(scratchPath, RESULTS_FILE_NAME)
  const existing = readResults(resultsPath)
  const key = { model: `${request.model.providerID}/${request.model.id}`, maxPromptBytes: request.maxPromptBytes }
  const pending = pendingWindows(windows, existing, key)
  const frozen = frozenPrompts(scratchPath, manifest, windows, request.maxPromptBytes)
  if (pending.length === ZERO) {
    return { calls: ZERO, skipped: windows.length, resultsPath, counts: [] }
  }
  const runtime = await startJudgeServer(request.model)
  let produced: ReadonlyArray<WindowResult> = []
  try {
    const own = existing.filter((result) => result.model === key.model && result.maxPromptBytes === key.maxPromptBytes)
    const context = contextOf(runtime, request, scratchPath, frozen, initialFindings(own, windows))
    produced = await executePending(context, pending)
  } finally {
    await stopJudgeServer(runtime)
  }
  return {
    calls: produced.length,
    skipped: windows.length - pending.length,
    resultsPath,
    counts: countsOf(produced),
  }
}

function contextOf(
  runtime: JudgeRuntime,
  request: RunRequest,
  scratchPath: string,
  frozen: ReadonlyMap<string, string>,
  findings: Map<string, Array<SentFinding>>,
): RunContext {
  return {
    runtime,
    model: request.model,
    maxPromptBytes: request.maxPromptBytes,
    concurrency: request.concurrency,
    payloads: payloadMap(scratchPath),
    frozen,
    findings,
    resultsPath: join(scratchPath, RESULTS_FILE_NAME),
  }
}
