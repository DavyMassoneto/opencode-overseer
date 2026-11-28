import { MINIMUM_NEW_TOKENS } from "./constants"
import { type MaybeBase, type Tokens } from "./types"

export function stepInputTokens(tokens: Tokens): number {
  return tokens.input + tokens.cacheRead + tokens.cacheWrite
}

export function newWorkForStep(base: MaybeBase, tokens: Tokens): number {
  if (base) {
    const delta = stepInputTokens(tokens) - base
    if (delta > MINIMUM_NEW_TOKENS) {
      return tokens.output + delta
    }
  }
  return tokens.output
}

export function nextBase(tokens: Tokens): MaybeBase {
  const read = stepInputTokens(tokens)
  if (read > MINIMUM_NEW_TOKENS) {
    return read + tokens.output
  }
  return null
}
