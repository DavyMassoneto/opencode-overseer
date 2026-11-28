import { type EvaluationInput, type GroupScore, type ResultKey, type ScoreResult } from "./evaluation"
import { compareGroups, groupOf } from "./scoring"

export function scoreReplay(input: EvaluationInput): ScoreResult {
  const keys = new Map<string, ResultKey>()
  for (const result of input.results) {
    keys.set(`${result.model}|${result.maxPromptBytes}`, { model: result.model, maxPromptBytes: result.maxPromptBytes })
  }
  const groups: Array<GroupScore> = []
  for (const key of keys.values()) {
    groups.push(groupOf(input, key))
  }
  groups.sort(compareGroups)
  return { groups, unverified: !input.annotations }
}
