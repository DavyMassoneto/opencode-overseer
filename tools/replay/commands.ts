import {
  capsInvalidOf,
  capsOf,
  firstOf,
  invalidNumberOf,
  missingOf,
  modelOf,
  numberOr,
  setOf,
  textOf,
  unknownFlagOf,
  usageOf,
  valuesOf,
} from "./arguments"
import {
  COMMAND_FREEZE,
  COMMAND_REPORT,
  COMMAND_RUN,
  DEFAULT_CONCURRENCY,
  DEFAULT_TOOL_CALLS,
  DEFAULT_WORK_TOKENS,
  EMPTY_TEXT,
  ERROR_MODEL_INVALID,
  ERROR_SEPARATOR,
  ERROR_SET_INVALID,
  ERROR_UNKNOWN_COMMAND,
  FLAG_ANNOTATIONS,
  FLAG_CONCURRENCY,
  FLAG_CUTOFF,
  FLAG_DB,
  FLAG_EPISODES,
  FLAG_MANIFEST,
  FLAG_MAX_PROMPT_BYTES,
  FLAG_MODEL,
  FLAG_OUT,
  FLAG_SCRATCH,
  FLAG_SET,
  FLAG_TOOL_CALLS,
  FLAG_WORK_TOKENS,
  NEWLINE,
  ONE,
  ZERO,
} from "./constants"
import { type CommandOutcome, type FlagValues } from "./evaluation"

export function commandResult(argv: ReadonlyArray<string>): CommandOutcome {
  const command = argv[ZERO]
  const usage = usageOf(typeof command === "string" ? command : EMPTY_TEXT)
  const values = valuesOf(argv.slice(ONE))
  const unknown = unknownFlagOf(values)
  if (unknown) {
    return { kind: "rejected", message: `${ERROR_UNKNOWN_COMMAND}${ERROR_SEPARATOR}${unknown}${NEWLINE}${usage}` }
  }
  if (command === COMMAND_FREEZE) {
    return freezeCommand(values, usage)
  }
  if (command === COMMAND_RUN) {
    return runCommand(values, usage)
  }
  if (command === COMMAND_REPORT) {
    return reportCommand(values, usage)
  }
  return { kind: "rejected", message: `${ERROR_UNKNOWN_COMMAND}${NEWLINE}${usage}` }
}

function freezeCommand(values: FlagValues, usage: string): CommandOutcome {
  const missing = missingOf(values, [FLAG_DB, FLAG_SCRATCH, FLAG_EPISODES, FLAG_CUTOFF])
  if (missing.length > ZERO) {
    return { kind: "rejected", message: `${missing}${NEWLINE}${usage}` }
  }
  const numbers = invalidNumberOf(values, [FLAG_CUTOFF, FLAG_WORK_TOKENS, FLAG_TOOL_CALLS])
  if (numbers.length > ZERO) {
    return { kind: "rejected", message: `${numbers}${NEWLINE}${usage}` }
  }
  const caps = capsInvalidOf(values)
  if (caps.length > ZERO) {
    return { kind: "rejected", message: `${caps}${NEWLINE}${usage}` }
  }
  return {
    kind: "freeze",
    databasePath: textOf(values, FLAG_DB),
    scratchPath: textOf(values, FLAG_SCRATCH),
    episodesPath: textOf(values, FLAG_EPISODES),
    cutoff: numberOr(values, FLAG_CUTOFF, ZERO),
    maxPromptBytes: capsOf(values),
    workTokens: numberOr(values, FLAG_WORK_TOKENS, DEFAULT_WORK_TOKENS),
    toolCalls: numberOr(values, FLAG_TOOL_CALLS, DEFAULT_TOOL_CALLS),
  }
}

function runCommand(values: FlagValues, usage: string): CommandOutcome {
  const missing = missingOf(values, [FLAG_MANIFEST, FLAG_MODEL, FLAG_MAX_PROMPT_BYTES, FLAG_SET])
  if (missing.length > ZERO) {
    return { kind: "rejected", message: `${missing}${NEWLINE}${usage}` }
  }
  const numbers = invalidNumberOf(values, [FLAG_MAX_PROMPT_BYTES, FLAG_CONCURRENCY])
  if (numbers.length > ZERO) {
    return { kind: "rejected", message: `${numbers}${NEWLINE}${usage}` }
  }
  const model = modelOf(textOf(values, FLAG_MODEL))
  const set = setOf(textOf(values, FLAG_SET))
  if (!set) {
    return { kind: "rejected", message: `${ERROR_SET_INVALID}${NEWLINE}${usage}` }
  }
  if (!model) {
    return { kind: "rejected", message: `${ERROR_MODEL_INVALID}${NEWLINE}${usage}` }
  }
  return {
    kind: "run",
    manifestPath: textOf(values, FLAG_MANIFEST),
    model,
    maxPromptBytes: numberOr(values, FLAG_MAX_PROMPT_BYTES, ZERO),
    set,
    concurrency: numberOr(values, FLAG_CONCURRENCY, DEFAULT_CONCURRENCY),
  }
}

function reportCommand(values: FlagValues, usage: string): CommandOutcome {
  const missing = missingOf(values, [FLAG_MANIFEST, FLAG_OUT])
  if (missing.length > ZERO) {
    return { kind: "rejected", message: `${missing}${NEWLINE}${usage}` }
  }
  return {
    kind: "report",
    manifestPath: textOf(values, FLAG_MANIFEST),
    annotationsPath: firstOf(values, FLAG_ANNOTATIONS),
    outPath: textOf(values, FLAG_OUT),
  }
}
