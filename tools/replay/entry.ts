import { commandResult } from "./commands"
import {
  ARGUMENT_OFFSET,
  ERROR_SEPARATOR,
  ERROR_UNKNOWN_FAILURE,
  EXIT_FAILURE,
  EXIT_OK,
  EXIT_USAGE,
  NEWLINE,
  SUMMARY_GROUPS,
  SUMMARY_LINE,
  SUMMARY_PROMPTS,
  SUMMARY_REPORT,
  SUMMARY_RESULTS,
  SUMMARY_RUN,
  SUMMARY_SKIPPED,
  SUMMARY_WINDOWS,
} from "./constants"
import { type ReportCommand, type RunCommand, type RunRequest } from "./evaluation"
import { freeze } from "./freeze"
import { writeReport } from "./report"
import { runJudge } from "./run"
import { type CommandLine, type FreezeRequest } from "./types"

export function runReplay(argv: ReadonlyArray<string>): void {
  const result = commandResult(argv)
  if (result.kind === "freeze") {
    executeFreeze(result)
  } else if (result.kind === "run") {
    executeRun(result)
  } else if (result.kind === "report") {
    executeReport(result)
  } else {
    failWith(result.message, EXIT_USAGE)
  }
}

function executeFreeze(command: CommandLine): void {
  try {
    const outcome = freeze(requestOf(command))
    const text = `${SUMMARY_LINE}${outcome.manifestPath}${SUMMARY_WINDOWS}${outcome.windows}${SUMMARY_PROMPTS}${outcome.prompts}`
    process.stdout.write(text + NEWLINE)
    process.exitCode = EXIT_OK
  } catch (error) {
    failWith(error instanceof Error ? error.message : ERROR_UNKNOWN_FAILURE, EXIT_FAILURE)
  }
}

function executeRun(command: RunCommand): void {
  runJudge(runRequestOf(command)).then(
    (summary) => {
      const counts = summary.counts.map((row) => `${row.label}${ERROR_SEPARATOR}${row.count}`).join(", ")
      const text = `${SUMMARY_RUN}${summary.calls}${SUMMARY_SKIPPED}${summary.skipped}${SUMMARY_RESULTS}${counts}`
      process.stdout.write(text + NEWLINE)
      process.exitCode = EXIT_OK
    },
    (error: Error) => {
      failWith(error instanceof Error ? error.message : ERROR_UNKNOWN_FAILURE, EXIT_FAILURE)
    },
  )
}

function executeReport(command: ReportCommand): void {
  try {
    const groups = writeReport(command)
    process.stdout.write(`${SUMMARY_REPORT}${command.outPath}${SUMMARY_GROUPS}${groups}${NEWLINE}`)
    process.exitCode = EXIT_OK
  } catch (error) {
    failWith(error instanceof Error ? error.message : ERROR_UNKNOWN_FAILURE, EXIT_FAILURE)
  }
}

function failWith(message: string, code: number): void {
  process.stderr.write(message + NEWLINE)
  process.exitCode = code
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

function runRequestOf(command: RunCommand): RunRequest {
  return {
    manifestPath: command.manifestPath,
    model: command.model,
    maxPromptBytes: command.maxPromptBytes,
    set: command.set,
    concurrency: command.concurrency,
  }
}

runReplay(process.argv.slice(ARGUMENT_OFFSET))
