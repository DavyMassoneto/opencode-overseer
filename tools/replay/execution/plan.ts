import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { type ClosedWindow, type SentFinding } from "#overseer/modules/review/public"
import {
  ERROR_PROMPT_HASH,
  ERROR_PROMPT_MISSING,
  ERROR_SEPARATOR,
  KEY_SEPARATOR,
  PROMPT_KIND_BUILT,
  TEXT_ENCODING,
  WINDOWS_FILE_NAME,
} from "../constants"
import {
  FINDING_CODES,
  type MaybeFindingCode,
  type MaybeManifestPrompt,
  type MaybeSentFinding,
  OUTCOME_FINDING,
  SET_EPISODES,
  SET_EVALUATION,
  type WindowResult,
} from "../evaluation"
import { sha256Hex } from "../manifest"
import { readWindows } from "../outcomes"
import { type ManifestPrompt, type ManifestWindow, type ReplayManifest } from "../types"

export function setWindowsOf(manifest: ReplayManifest, set: string): ReadonlyArray<ManifestWindow> {
  const identifiers = identifiersOf(manifest, set)
  return manifest.windows.filter((window) => identifiers.has(window.id))
}

function identifiersOf(manifest: ReplayManifest, set: string): ReadonlySet<string> {
  if (set === SET_EPISODES) {
    const identifiers = new Set<string>()
    for (const episode of manifest.episodes) {
      if (episode.window) {
        identifiers.add(episode.window)
      }
    }
    return identifiers
  }
  if (set === SET_EVALUATION) {
    return new Set(manifest.sample.evaluation)
  }
  return new Set(manifest.sample.development)
}

export function payloadMap(scratchPath: string): ReadonlyMap<string, ClosedWindow> {
  const payloads = new Map<string, ClosedWindow>()
  for (const payload of readWindows(join(scratchPath, WINDOWS_FILE_NAME))) {
    payloads.set(payload.id, payload.window)
  }
  return payloads
}

export function frozenPrompts(
  scratchPath: string,
  manifest: ReplayManifest,
  windows: ReadonlyArray<ManifestWindow>,
  maxPromptBytes: number,
): ReadonlyMap<string, string> {
  const texts = new Map<string, string>()
  for (const window of windows) {
    const prompt = promptOf(manifest, window.id, maxPromptBytes)
    if (!prompt) {
      throw new Error(ERROR_PROMPT_MISSING + ERROR_SEPARATOR + window.id)
    }
    if (prompt.kind === PROMPT_KIND_BUILT) {
      texts.set(window.id, frozenText(scratchPath, prompt, window.id))
    }
  }
  return texts
}

function promptOf(manifest: ReplayManifest, windowID: string, maxPromptBytes: number): MaybeManifestPrompt {
  for (const prompt of manifest.prompts) {
    if (prompt.window === windowID && prompt.maxPromptBytes === maxPromptBytes) {
      return prompt
    }
  }
  return null
}

function frozenText(scratchPath: string, prompt: ManifestPrompt, windowID: string): string {
  if (!prompt.file || !prompt.hash) {
    throw new Error(ERROR_PROMPT_MISSING + ERROR_SEPARATOR + windowID)
  }
  const path = join(scratchPath, prompt.file)
  if (!existsSync(path)) {
    throw new Error(ERROR_PROMPT_MISSING + ERROR_SEPARATOR + windowID)
  }
  const text = readFileSync(path, TEXT_ENCODING)
  if (sha256Hex(text) !== prompt.hash) {
    throw new Error(ERROR_PROMPT_HASH + ERROR_SEPARATOR + windowID)
  }
  return text
}

export function familyOf(window: ManifestWindow): string {
  return window.child + KEY_SEPARATOR + window.objective
}

export function initialFindings(
  results: ReadonlyArray<WindowResult>,
  windows: ReadonlyArray<ManifestWindow>,
): Map<string, Array<SentFinding>> {
  const families = new Map<string, string>()
  for (const window of windows) {
    families.set(window.id, familyOf(window))
  }
  const findings = new Map<string, Array<SentFinding>>()
  for (const result of results) {
    const family = families.get(result.window)
    if (family && result.outcome === OUTCOME_FINDING) {
      pushFinding(findings, family, result)
    }
  }
  return findings
}

export function pushFinding(findings: Map<string, Array<SentFinding>>, family: string, result: WindowResult): void {
  const found = findingOf(result)
  if (found) {
    const existing = findings.get(family)
    if (existing) {
      existing.push(found)
    } else {
      findings.set(family, [found])
    }
  }
}

function findingOf(result: WindowResult): MaybeSentFinding {
  if (!result.code || !result.reason) {
    return null
  }
  const code = findingCodeOf(result.code)
  if (!code) {
    return null
  }
  return { code, reason: result.reason, evidence: result.messageIDs, noticeID: result.window }
}

function findingCodeOf(value: string): MaybeFindingCode {
  for (const code of FINDING_CODES) {
    if (code === value) {
      return code
    }
  }
  return null
}
