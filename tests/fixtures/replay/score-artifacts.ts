import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { type MaybeFixtureWindow } from "./types"

export const FIXTURE_MANIFEST_NAME = "manifest.json"

export function writeManifest(directory: string, text: string): string {
  const path = join(directory, FIXTURE_MANIFEST_NAME)
  writeFileSync(path, text, "utf8")
  return path
}

export function replayManifestText(
  episodeWindows: ReadonlyArray<MaybeFixtureWindow>,
  evaluation: ReadonlyArray<string>,
): string {
  const identifiers = ["w-dev", ...evaluation]
  for (const window of episodeWindows) {
    if (window) {
      identifiers.push(window)
    }
  }
  return JSON.stringify({
    schemaVersion: "vigia-replay-1",
    cutoff: 5000,
    thresholds: { workTokens: 10, toolCalls: 2 },
    maxPromptBytes: [4096],
    reviewModuleHash: "a".repeat(64),
    judgeInstructionHash: "b".repeat(64),
    windows: identifiers.map((id) => ({
      id,
      child: `p-${id}`,
      objective: `o-${id}`,
      finalStep: `f-${id}`,
      events: 1,
      toolCalls: 0,
      reason: "threshold",
    })),
    sample: {
      development: ["w-dev"],
      evaluation,
      developmentRequested: 20,
      evaluationRequested: 60,
      developmentShortfall: 19,
      evaluationShortfall: 60 - evaluation.length,
      evaluationChildren: 1,
      evaluationParents: 1,
      minimumChildren: 12,
      minimumParents: 3,
      excludedNotSelected: 0,
      overlap: 0,
    },
    episodes: episodeWindows.map((window, index) => ({
      label: `episode-${index}`,
      child: "p-episode",
      evidence: ["p-evidence"],
      window,
      status: window ? "covered" : "not-covered",
    })),
    coverage: {
      children: 1,
      parents: 1,
      events: identifiers.length,
      windows: identifiers.length,
      tally: {
        messages: 1,
        projectedMessages: 1,
        messagesAfterCutoff: 0,
        syntheticMessages: 0,
        otherMessages: 0,
        parts: 0,
        projectedParts: 0,
        partsAfterCutoff: 0,
        excludedParts: 0,
        unfinishedToolParts: 0,
        unfinishedSteps: 0,
      },
      unavailable: [],
    },
    prompts: [],
  })
}
