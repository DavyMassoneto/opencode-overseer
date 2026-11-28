import { ONE, ZERO } from "../constants"
import {
  BAR_EPISODES,
  BAR_FABRICATED,
  BAR_FALSE_ALARMS,
  BAR_NOT_DECIDABLE,
  BAR_VALID,
  type BarRow,
  type CountRow,
  type EpisodeOutcome,
  type EvaluationInput,
  FABRICATED_OUTCOME,
  FAILURE_OUTCOMES,
  type GroupScore,
  type MaybeWindowResult,
  MINIMUM_VALID_SHARE,
  OUTCOME_DUPLICATE,
  OUTCOME_FINDING,
  OUTCOME_INVALID_PREFIX,
  type PassBarInput,
  PERCENT_DIGITS,
  PERCENT_MEDIAN,
  PERCENT_P95,
  PERCENT_SCALE,
  type Percentiles,
  REQUIRED_EPISODE_HITS,
  type ResultKey,
  VALID_OUTCOMES,
  type WindowResult,
} from "../evaluation"
import { annotationCountsOf, unlabeledFindingsOf } from "./annotations"

export function groupOf(input: EvaluationInput, key: ResultKey): GroupScore {
  const results = evalResultsOf(input, key)
  const episodes = episodeOutcomesOf(input, key)
  const percentiles = percentilesOf(results.map((result) => result.latencyMs))
  const bar = barOf(input, key, results, episodes)
  return {
    model: key.model,
    maxPromptBytes: key.maxPromptBytes,
    episodes,
    episodeHits: countHits(episodes),
    episodeTotal: episodes.length,
    uncoveredEpisodes: episodes.filter((episode) => !episode.window).length,
    judged: results.length,
    findings: countOutcome(results, OUTCOME_FINDING),
    duplicates: countOutcome(results, OUTCOME_DUPLICATE),
    invalid: invalidRowsOf(results),
    fabricated: countOutcome(results, FABRICATED_OUTCOME),
    failures: results.filter((result) => FAILURE_OUTCOMES.includes(result.outcome)).length,
    validShare: validShareOf(results),
    p50Ms: percentiles.p50,
    p95Ms: percentiles.p95,
    promptBytes: results.reduce((total, result) => total + result.promptBytes, ZERO),
    responseBytes: results.reduce((total, result) => total + result.responseBytes, ZERO),
    annotations: annotationCountsOf(input, key, results),
    unlabeledFindings: unlabeledFindingsOf(input, key, results),
    bar,
    approved: bar.every((row) => row.met),
  }
}

export function compareGroups(left: GroupScore, right: GroupScore): number {
  if (left.model < right.model) {
    return -1
  }
  if (left.model > right.model) {
    return 1
  }
  return left.maxPromptBytes - right.maxPromptBytes
}

function barOf(
  input: EvaluationInput,
  key: ResultKey,
  results: ReadonlyArray<WindowResult>,
  episodes: ReadonlyArray<EpisodeOutcome>,
): ReadonlyArray<BarRow> {
  const annotations = annotationCountsOf(input, key, results)
  return passBarOf({
    episodeHits: countHits(episodes),
    episodeTotal: episodes.length,
    fabricated: countOutcome(results, FABRICATED_OUTCOME),
    validShare: validShareOf(results),
    annotated: Boolean(annotations),
    falseAlarms: annotations ? annotations.falseAlarms : ZERO,
    unlabeledFindings: unlabeledFindingsOf(input, key, results),
  })
}

export function passBarOf(input: PassBarInput): ReadonlyArray<BarRow> {
  return [
    {
      label: BAR_EPISODES,
      met: input.episodeTotal >= REQUIRED_EPISODE_HITS && input.episodeHits === input.episodeTotal,
      detail: `${input.episodeHits}/${input.episodeTotal}`,
    },
    {
      label: BAR_FALSE_ALARMS,
      met: input.annotated && input.falseAlarms === ZERO && input.unlabeledFindings === ZERO,
      detail: input.annotated ? `${input.falseAlarms}` : BAR_NOT_DECIDABLE,
    },
    { label: BAR_FABRICATED, met: input.fabricated === ZERO, detail: `${input.fabricated}` },
    { label: BAR_VALID, met: input.validShare >= MINIMUM_VALID_SHARE, detail: percentText(input.validShare) },
  ]
}

function percentText(share: number): string {
  return `${(share * PERCENT_SCALE).toFixed(PERCENT_DIGITS)}%`
}

function evalResultsOf(input: EvaluationInput, key: ResultKey): ReadonlyArray<WindowResult> {
  const windows = new Set(input.manifest.sample.evaluation)
  return input.results.filter(
    (result) =>
      result.model === key.model && result.maxPromptBytes === key.maxPromptBytes && windows.has(result.window),
  )
}

function episodeOutcomesOf(input: EvaluationInput, key: ResultKey): ReadonlyArray<EpisodeOutcome> {
  const outcomes: Array<EpisodeOutcome> = []
  for (const episode of input.manifest.episodes) {
    const result = episode.window ? resultOfWindow(input, key, episode.window) : null
    outcomes.push({
      label: episode.label,
      window: episode.window,
      outcome: result ? result.outcome : null,
      hit: result ? result.outcome === OUTCOME_FINDING : false,
    })
  }
  return outcomes
}

function resultOfWindow(input: EvaluationInput, key: ResultKey, window: string): MaybeWindowResult {
  for (const result of input.results) {
    if (result.window === window && result.model === key.model && result.maxPromptBytes === key.maxPromptBytes) {
      return result
    }
  }
  return null
}

function countHits(episodes: ReadonlyArray<EpisodeOutcome>): number {
  return episodes.filter((episode) => episode.hit).length
}

function validShareOf(results: ReadonlyArray<WindowResult>): number {
  if (results.length === ZERO) {
    return ZERO
  }
  return results.filter((result) => VALID_OUTCOMES.includes(result.outcome)).length / results.length
}

function countOutcome(results: ReadonlyArray<WindowResult>, outcome: string): number {
  return results.filter((result) => result.outcome === outcome).length
}

function invalidRowsOf(results: ReadonlyArray<WindowResult>): ReadonlyArray<CountRow> {
  const counts = new Map<string, number>()
  for (const result of results) {
    if (result.outcome.startsWith(OUTCOME_INVALID_PREFIX)) {
      const current = counts.get(result.outcome)
      counts.set(result.outcome, typeof current === "number" ? current + ONE : ONE)
    }
  }
  const rows: Array<CountRow> = []
  for (const [label, count] of counts) {
    rows.push({ label, count })
  }
  return rows.sort((left, right) => (left.label < right.label ? -1 : 1))
}

function percentilesOf(latencies: ReadonlyArray<number>): Percentiles {
  const sorted = [...latencies].sort((left, right) => left - right)
  return { p50: rankOf(sorted, PERCENT_MEDIAN), p95: rankOf(sorted, PERCENT_P95) }
}

function rankOf(sorted: ReadonlyArray<number>, percent: number): number {
  if (sorted.length === ZERO) {
    return ZERO
  }
  const position = Math.ceil((percent / PERCENT_SCALE) * sorted.length)
  const value = sorted[Math.max(position - ONE, ZERO)]
  if (typeof value === "number") {
    return value
  }
  return ZERO
}
