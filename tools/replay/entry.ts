import {
  ARGUMENT_OFFSET,
  COMMAND_FREEZE,
  DEFAULT_TOOL_CALLS,
  DEFAULT_WORK_TOKENS,
  EMPTY_TEXT,
  ERROR_INVALID_NUMBER,
  ERROR_MISSING_ARGUMENT,
  ERROR_NO_PROMPT_BYTES,
  ERROR_SEPARATOR,
  ERROR_UNKNOWN_COMMAND,
  ERROR_UNKNOWN_FAILURE,
  EXIT_FAILURE,
  EXIT_OK,
  EXIT_USAGE,
  FLAG_CUTOFF,
  FLAG_DB,
  FLAG_EPISODES,
  FLAG_MAX_PROMPT_BYTES,
  FLAG_SCRATCH,
  FLAG_TOOL_CALLS,
  FLAG_WORK_TOKENS,
  NEWLINE,
  ONE,
  STEP_TWO,
  SUMMARY_LINE,
  SUMMARY_PROMPTS,
  SUMMARY_WINDOWS,
  USAGE_TEXT,
  ZERO,
} from "./constants"
import { freeze } from "./freeze"
import { isKnownFlag, isPositiveInteger } from "./predicates"
import { type CommandLine, type CommandResult, type FreezeOutcome, type FreezeRequest, type MaybeString } from "./types"

export function runReplay(argv: ReadonlyArray<string>): void {
  const result = commandResult(argv)
  if (result.kind === "parsed") {
    execute(result)
  } else {
    process.stderr.write(result.message + NEWLINE)
    process.exitCode = EXIT_USAGE
  }
}

function commandResult(argv: ReadonlyArray<string>): CommandResult {
  if (argv.length === ZERO || argv[ZERO] !== COMMAND_FREEZE) {
    return { kind: "rejected", message: ERROR_UNKNOWN_COMMAND + ERROR_SEPARATOR + USAGE_TEXT }
  }
  return commandOf(valuesOf(argv.slice(ONE)))
}

function commandOf(values: ReadonlyMap<string, ReadonlyArray<string>>): CommandResult {
  const unknown = unknownFlagOf(values)
  if (unknown) {
    return { kind: "rejected", message: ERROR_UNKNOWN_COMMAND + ERROR_SEPARATOR + unknown + NEWLINE + USAGE_TEXT }
  }
  const invalid = validationOf(values)
  if (invalid.length > ZERO) {
    return { kind: "rejected", message: invalid + NEWLINE + USAGE_TEXT }
  }
  return {
    kind: "parsed",
    databasePath: textOf(values, FLAG_DB),
    scratchPath: textOf(values, FLAG_SCRATCH),
    episodesPath: textOf(values, FLAG_EPISODES),
    cutoff: Number(textOf(values, FLAG_CUTOFF)),
    maxPromptBytes: capsOf(values),
    workTokens: optionalNumber(values, FLAG_WORK_TOKENS, DEFAULT_WORK_TOKENS),
    toolCalls: optionalNumber(values, FLAG_TOOL_CALLS, DEFAULT_TOOL_CALLS),
  }
}

function validationOf(values: ReadonlyMap<string, ReadonlyArray<string>>): string {
  for (const flag of [FLAG_DB, FLAG_SCRATCH, FLAG_EPISODES, FLAG_CUTOFF]) {
    if (!firstOf(values, flag)) {
      return ERROR_MISSING_ARGUMENT + ERROR_SEPARATOR + flag
    }
  }
  for (const flag of [FLAG_CUTOFF, FLAG_WORK_TOKENS, FLAG_TOOL_CALLS]) {
    const text = firstOf(values, flag)
    if (text && !isPositiveInteger(text)) {
      return ERROR_INVALID_NUMBER + ERROR_SEPARATOR + flag
    }
  }
  const caps = values.get(FLAG_MAX_PROMPT_BYTES)
  if (!caps || caps.length === ZERO) {
    return ERROR_NO_PROMPT_BYTES
  }
  for (const cap of caps) {
    if (!isPositiveInteger(cap)) {
      return ERROR_INVALID_NUMBER + ERROR_SEPARATOR + FLAG_MAX_PROMPT_BYTES
    }
  }
  return EMPTY_TEXT
}

function valuesOf(args: ReadonlyArray<string>): ReadonlyMap<string, ReadonlyArray<string>> {
  const values = new Map<string, Array<string>>()
  for (let index = ZERO; index + ONE < args.length; index += STEP_TWO) {
    const flag = args[index]
    const value = args[index + ONE]
    if (typeof flag === "string" && typeof value === "string") {
      pushValue(values, flag, value)
    }
  }
  return values
}

function pushValue(values: Map<string, Array<string>>, flag: string, value: string): void {
  const found = values.get(flag)
  if (found) {
    found.push(value)
  } else {
    values.set(flag, [value])
  }
}

function unknownFlagOf(values: ReadonlyMap<string, ReadonlyArray<string>>): MaybeString {
  for (const flag of values.keys()) {
    if (!isKnownFlag(flag)) {
      return flag
    }
  }
  return null
}

function firstOf(values: ReadonlyMap<string, ReadonlyArray<string>>, flag: string): MaybeString {
  const found = values.get(flag)
  if (found && found.length > ZERO) {
    const first = found[ZERO]
    if (first) {
      return first
    }
  }
  return null
}

function textOf(values: ReadonlyMap<string, ReadonlyArray<string>>, flag: string): string {
  const found = firstOf(values, flag)
  if (found) {
    return found
  }
  return EMPTY_TEXT
}

function capsOf(values: ReadonlyMap<string, ReadonlyArray<string>>): ReadonlyArray<number> {
  const caps = values.get(FLAG_MAX_PROMPT_BYTES)
  const numbers: Array<number> = []
  if (caps) {
    for (const cap of caps) {
      numbers.push(Number(cap))
    }
  }
  return numbers
}

function optionalNumber(values: ReadonlyMap<string, ReadonlyArray<string>>, flag: string, absent: number): number {
  const text = firstOf(values, flag)
  if (text) {
    return Number(text)
  }
  return absent
}

function execute(command: CommandLine): void {
  try {
    const outcome = freeze(requestOf(command))
    process.stdout.write(summaryOf(outcome) + NEWLINE)
    process.exitCode = EXIT_OK
  } catch (error) {
    const text = error instanceof Error ? error.message : ERROR_UNKNOWN_FAILURE
    process.stderr.write(text + NEWLINE)
    process.exitCode = EXIT_FAILURE
  }
}

function requestOf(command: CommandLine): FreezeRequest {
  return {
    databasePath: command.databasePath,
    scratchPath: command.scratchPath,
    cutoff: command.cutoff,
    episodesPath: command.episodesPath,
    maxPromptBytes: command.maxPromptBytes,
    thresholds: { workTokens: command.workTokens, toolCalls: command.toolCalls },
  }
}

function summaryOf(outcome: FreezeOutcome): string {
  const counts = SUMMARY_WINDOWS + String(outcome.windows) + SUMMARY_PROMPTS + String(outcome.prompts)
  return SUMMARY_LINE + outcome.manifestPath + counts
}

runReplay(process.argv.slice(ARGUMENT_OFFSET))
