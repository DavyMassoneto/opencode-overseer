import {
  COMMAND_REPORT,
  COMMAND_RUN,
  EMPTY_TEXT,
  ERROR_INVALID_NUMBER,
  ERROR_MISSING_ARGUMENT,
  ERROR_NO_PROMPT_BYTES,
  ERROR_SEPARATOR,
  FLAG_MAX_PROMPT_BYTES,
  ONE,
  STEP_TWO,
  USAGE_REPORT,
  USAGE_RUN,
  USAGE_TEXT,
  ZERO,
} from "./constants"
import {
  type FlagValues,
  type MaybeJudgeModel,
  type MaybeReplaySet,
  SET_DEVELOPMENT,
  SET_EPISODES,
  SET_EVALUATION,
} from "./evaluation"
import { isKnownFlag, isPositiveInteger } from "./predicates"
import { type MaybeString } from "./types"

export function valuesOf(args: ReadonlyArray<string>): FlagValues {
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

export function unknownFlagOf(values: FlagValues): MaybeString {
  for (const flag of values.keys()) {
    if (!isKnownFlag(flag)) {
      return flag
    }
  }
  return null
}

export function firstOf(values: FlagValues, flag: string): MaybeString {
  const found = values.get(flag)
  if (found && found.length > ZERO) {
    const first = found[ZERO]
    if (first) {
      return first
    }
  }
  return null
}

export function textOf(values: FlagValues, flag: string): string {
  const found = firstOf(values, flag)
  if (found) {
    return found
  }
  return EMPTY_TEXT
}

export function numberOr(values: FlagValues, flag: string, absent: number): number {
  const text = firstOf(values, flag)
  if (text) {
    return Number(text)
  }
  return absent
}

export function capsOf(values: FlagValues): ReadonlyArray<number> {
  const caps = values.get(FLAG_MAX_PROMPT_BYTES)
  const numbers: Array<number> = []
  if (caps) {
    for (const cap of caps) {
      numbers.push(Number(cap))
    }
  }
  return numbers
}

export function missingOf(values: FlagValues, flags: ReadonlyArray<string>): string {
  for (const flag of flags) {
    if (!firstOf(values, flag)) {
      return ERROR_MISSING_ARGUMENT + ERROR_SEPARATOR + flag
    }
  }
  return EMPTY_TEXT
}

export function invalidNumberOf(values: FlagValues, flags: ReadonlyArray<string>): string {
  for (const flag of flags) {
    const text = firstOf(values, flag)
    if (text && !isPositiveInteger(text)) {
      return ERROR_INVALID_NUMBER + ERROR_SEPARATOR + flag
    }
  }
  return EMPTY_TEXT
}

export function capsInvalidOf(values: FlagValues): string {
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

export function modelOf(text: string): MaybeJudgeModel {
  const slash = text.indexOf("/")
  if (slash <= ZERO || slash === text.length - ONE) {
    return null
  }
  return { providerID: text.slice(ZERO, slash), id: text.slice(slash + ONE) }
}

export function setOf(text: string): MaybeReplaySet {
  if (text === SET_EPISODES) {
    return SET_EPISODES
  }
  if (text === SET_EVALUATION) {
    return SET_EVALUATION
  }
  if (text === SET_DEVELOPMENT) {
    return SET_DEVELOPMENT
  }
  return null
}

export function usageOf(command: string): string {
  if (command === COMMAND_RUN) {
    return USAGE_RUN
  }
  if (command === COMMAND_REPORT) {
    return USAGE_REPORT
  }
  return USAGE_TEXT
}
