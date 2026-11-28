import { writeFileSync } from "node:fs"
import { dirname, isAbsolute, join, relative, resolve } from "node:path"
import { ERROR_OUTSIDE_SCRATCH, ERROR_SEPARATOR, NEWLINE, PARENT_PREFIX, TEXT_ENCODING, ZERO } from "./constants"
import {
  type BarRow,
  type CountRow,
  EMPTY_LINE,
  type GroupScore,
  PERCENT_DIGITS,
  PERCENT_SCALE,
  REPORT_ANNOTATIONS,
  REPORT_APPROVED,
  REPORT_BAR_MET,
  REPORT_BAR_MISSED,
  REPORT_BYTES,
  REPORT_BYTES_SUFFIX,
  REPORT_DEVIATIONS_SUFFIX,
  REPORT_DUPLICATES,
  REPORT_EMPTY_GROUPS,
  REPORT_EPISODES,
  REPORT_EXPECTED_EPISODES,
  REPORT_FABRICATED,
  REPORT_FAILURES,
  REPORT_FALSE_ALARMS_SUFFIX,
  REPORT_FINDINGS,
  REPORT_GROUP_SEPARATOR,
  REPORT_GROUP_TITLE,
  REPORT_INVALID,
  REPORT_INVALID_ROW,
  REPORT_JUDGED,
  REPORT_LATENCY,
  REPORT_NO_FALSE_ALARM,
  REPORT_NOT_APPROVED,
  REPORT_PASS_BAR,
  REPORT_SEPARATOR,
  REPORT_TITLE,
  REPORT_TOKENS,
  REPORT_UNCOVERED,
  REPORT_UNLABELED,
  REPORT_UNVERIFIED,
  REPORT_UNVERIFIED_WARNING,
  REPORT_VALID_SHARE,
  REPORT_VALUE_SEPARATOR,
  REPORT_VERDICT,
  REPORT_WINDOWS_SUFFIX,
  RESULTS_FILE_NAME,
  type ReportCommand,
  type ScoreResult,
} from "./evaluation"
import { readAnnotations, readManifest, readResults } from "./outcomes"
import { scoreReplay } from "./score"

export function renderReport(score: ScoreResult): string {
  const lines: Array<string> = [REPORT_TITLE, EMPTY_LINE, REPORT_PASS_BAR, EMPTY_LINE]
  if (score.unverified) {
    lines.push(REPORT_UNVERIFIED_WARNING, EMPTY_LINE)
  }
  if (score.groups.length === ZERO) {
    lines.push(REPORT_EMPTY_GROUPS)
  }
  for (const group of score.groups) {
    lines.push(...groupLines(group), EMPTY_LINE)
  }
  return lines.join(NEWLINE)
}

function groupLines(group: GroupScore): ReadonlyArray<string> {
  const title = REPORT_GROUP_TITLE + group.model + REPORT_GROUP_SEPARATOR + String(group.maxPromptBytes)
  const lines: Array<string> = [title + REPORT_BYTES_SUFFIX, EMPTY_LINE]
  lines.push(`${REPORT_EPISODES}${group.episodeHits}/${group.episodeTotal} (${REPORT_EXPECTED_EPISODES})`)
  lines.push(REPORT_UNCOVERED + String(group.uncoveredEpisodes))
  lines.push(REPORT_JUDGED + String(group.judged))
  lines.push(REPORT_FINDINGS + String(group.findings))
  lines.push(REPORT_DUPLICATES + String(group.duplicates))
  lines.push(REPORT_INVALID + String(group.invalid.reduce(sumCount, ZERO)))
  for (const row of group.invalid) {
    lines.push(invalidLine(row))
  }
  lines.push(REPORT_FABRICATED + String(group.fabricated))
  lines.push(REPORT_FAILURES + String(group.failures))
  lines.push(REPORT_VALID_SHARE + percentText(group.validShare))
  lines.push(`${REPORT_LATENCY}${group.p50Ms}${REPORT_SEPARATOR}${group.p95Ms}`)
  lines.push(`${REPORT_BYTES}${group.promptBytes}${REPORT_SEPARATOR}${group.responseBytes}`)
  lines.push(REPORT_TOKENS)
  lines.push(annotationsLine(group))
  if (group.unlabeledFindings > ZERO) {
    lines.push(REPORT_UNLABELED + String(group.unlabeledFindings))
  }
  lines.push(REPORT_VERDICT + (group.approved ? REPORT_APPROVED : REPORT_NOT_APPROVED))
  for (const row of group.bar) {
    lines.push(barLine(row))
  }
  return lines
}

function sumCount(total: number, row: CountRow): number {
  return total + row.count
}

function invalidLine(row: CountRow): string {
  return REPORT_INVALID_ROW + row.label + REPORT_VALUE_SEPARATOR + String(row.count)
}

function annotationsLine(group: GroupScore): string {
  const annotations = group.annotations
  if (!annotations) {
    return REPORT_UNVERIFIED
  }
  const counts = `${annotations.deviations}${REPORT_DEVIATIONS_SUFFIX}${annotations.falseAlarms}${REPORT_FALSE_ALARMS_SUFFIX}`
  const unchanged =
    annotations.falseAlarms === ZERO ? REPORT_NO_FALSE_ALARM + String(group.judged) + REPORT_WINDOWS_SUFFIX : EMPTY_LINE
  if (unchanged.length > ZERO) {
    return REPORT_ANNOTATIONS + counts + NEWLINE + unchanged
  }
  return REPORT_ANNOTATIONS + counts
}

function barLine(row: BarRow): string {
  const prefix = row.met ? REPORT_BAR_MET : REPORT_BAR_MISSED
  return `${prefix + row.label} (${row.detail})`
}

function percentText(share: number): string {
  return `${(share * PERCENT_SCALE).toFixed(PERCENT_DIGITS)}%`
}

export function writeReport(command: ReportCommand): number {
  const scratchPath = dirname(command.manifestPath)
  const target = resolve(command.outPath)
  const inside = relative(resolve(scratchPath), target)
  if (inside.length === ZERO || isAbsolute(inside) || inside.startsWith(PARENT_PREFIX)) {
    throw new Error(ERROR_OUTSIDE_SCRATCH + ERROR_SEPARATOR + target)
  }
  const manifest = readManifest(command.manifestPath)
  const results = readResults(join(scratchPath, RESULTS_FILE_NAME))
  const annotations = command.annotationsPath ? readAnnotations(command.annotationsPath) : null
  const score = scoreReplay({ manifest, results, annotations })
  writeFileSync(target, renderReport(score), TEXT_ENCODING)
  return score.groups.length
}
