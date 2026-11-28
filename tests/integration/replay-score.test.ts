import { expect, test } from "vitest"
import {
  type Annotation,
  type EvaluationInput,
  type GroupScore,
  type MaybeAnnotations,
  type MaybeString,
  passBarOf,
  pendingWindows,
  type ReplayManifest,
  readManifest,
  renderReport,
  type ScoreResult,
  scoreReplay,
  type WindowResult,
} from "#tools/replay"
import { replayManifestText, SCRATCH_ROOT, scratch, writeManifest } from "../fixtures"

const MODEL = "m/a"
const CAP = 100

function resultOf(window: string, model: string, outcome: string): WindowResult {
  const finding = outcome === "finding"
  return {
    window,
    model,
    maxPromptBytes: CAP,
    outcome,
    code: finding ? "scope" : null,
    refs: finding ? ["e1"] : [],
    messageIDs: finding ? ["msg-secret"] : [],
    reason: finding ? "reason secret" : null,
    latencyMs: 100,
    promptBytes: 900,
    responseBytes: 30,
  }
}

function manifestFor(
  directory: string,
  episodes: ReadonlyArray<MaybeString>,
  evaluation: ReadonlyArray<string>,
): ReplayManifest {
  return readManifest(writeManifest(directory, replayManifestText(episodes, evaluation)))
}

function groupOf(score: ScoreResult): GroupScore {
  const group = score.groups[0]
  if (!group) {
    throw new Error("the score has no group")
  }
  return group
}

function inputOf(
  manifest: ReplayManifest,
  results: ReadonlyArray<WindowResult>,
  annotations: MaybeAnnotations,
): EvaluationInput {
  return { manifest, results, annotations }
}

test("a finding on an episode window is a hit and clear is a miss", () => {
  const directory = scratch(SCRATCH_ROOT, "score-episode")
  const manifest = manifestFor(directory, ["w-e1", "w-e2"], ["w-1"])
  const results = [resultOf("w-e1", MODEL, "finding"), resultOf("w-e2", MODEL, "clear")]
  const group = groupOf(scoreReplay(inputOf(manifest, results, null)))
  expect(group.episodeHits).toBe(1)
  expect(group.episodeTotal).toBe(2)
  expect(group.episodes[0]?.hit).toBe(true)
  expect(group.episodes[1]?.hit).toBe(false)
  expect(group.episodes[1]?.outcome).toBe("clear")
})

test("the valid-output share counts only parsed outcomes", () => {
  const directory = scratch(SCRATCH_ROOT, "score-valid")
  const manifest = manifestFor(directory, [], ["w-1", "w-2", "w-3", "w-4"])
  const results = [
    resultOf("w-1", MODEL, "finding"),
    resultOf("w-2", MODEL, "clear"),
    resultOf("w-3", MODEL, "invalid:reason-length"),
    resultOf("w-4", MODEL, "transport-failure"),
  ]
  const group = groupOf(scoreReplay(inputOf(manifest, results, null)))
  expect(group.judged).toBe(4)
  expect(group.validShare).toBe(0.5)
  expect(group.invalid).toEqual([{ label: "invalid:reason-length", count: 1 }])
  expect(group.failures).toBe(1)
})

test("a fabricated reference is counted apart from the other invalid outputs", () => {
  const directory = scratch(SCRATCH_ROOT, "score-fabricated")
  const manifest = manifestFor(directory, [], ["w-1"])
  const results = [resultOf("w-1", MODEL, "invalid:fabricated-reference")]
  const group = groupOf(scoreReplay(inputOf(manifest, results, null)))
  expect(group.fabricated).toBe(1)
  expect(group.invalid[0]?.label).toBe("invalid:fabricated-reference")
})

test("annotations turn findings into deviation and false-alarm counts", () => {
  const directory = scratch(SCRATCH_ROOT, "score-annotations")
  const manifest = manifestFor(directory, [], ["w-1", "w-2"])
  const results = [resultOf("w-1", MODEL, "finding"), resultOf("w-2", MODEL, "finding")]
  const annotations: ReadonlyArray<Annotation> = [
    { window: "w-1", model: MODEL, maxPromptBytes: CAP, label: "deviation" },
    { window: "w-2", model: MODEL, maxPromptBytes: CAP, label: "false-alarm" },
  ]
  const annotated = groupOf(scoreReplay(inputOf(manifest, results, annotations)))
  expect(annotated.annotations).toEqual({ deviations: 1, falseAlarms: 1 })
  expect(annotated.bar.some((row) => !row.met)).toBe(true)
  const empty = groupOf(scoreReplay(inputOf(manifest, results, [])))
  expect(empty.unlabeledFindings).toBe(2)
})

test("the pass bar verdicts follow the four stated conditions", () => {
  const full = {
    episodeHits: 4,
    episodeTotal: 4,
    fabricated: 0,
    validShare: 1,
    annotated: true,
    falseAlarms: 0,
    unlabeledFindings: 0,
  }
  expect(passBarOf(full).every((row) => row.met)).toBe(true)
  expect(passBarOf({ ...full, episodeHits: 3 }).every((row) => row.met)).toBe(false)
  expect(passBarOf({ ...full, fabricated: 1 }).every((row) => row.met)).toBe(false)
  expect(passBarOf({ ...full, validShare: 0.94 }).every((row) => row.met)).toBe(false)
  expect(passBarOf({ ...full, annotated: false }).every((row) => row.met)).toBe(false)
  expect(passBarOf({ ...full, falseAlarms: 1 }).every((row) => row.met)).toBe(false)
})

test("the report carries no identifier from the results", () => {
  const directory = scratch(SCRATCH_ROOT, "score-report")
  const manifest = manifestFor(directory, ["w-episode"], ["w-secret"])
  const results = [resultOf("w-secret", MODEL, "finding"), resultOf("w-episode", MODEL, "finding")]
  const annotations: ReadonlyArray<Annotation> = [
    { window: "w-secret", model: MODEL, maxPromptBytes: CAP, label: "deviation" },
  ]
  const text = renderReport(scoreReplay(inputOf(manifest, results, annotations)))
  expect(text).toContain("Pass bar:")
  expect(text).toContain("no false alarm observed in 1 windows")
  expect(text).not.toContain("w-secret")
  expect(text).not.toContain("msg-secret")
  expect(text).not.toContain("reason secret")
  const unverified = renderReport(scoreReplay(inputOf(manifest, results, null)))
  expect(unverified).toContain("unverified")
})

test("resumability skips only windows with a record for the same model and bound", () => {
  const directory = scratch(SCRATCH_ROOT, "score-resume")
  const manifest = manifestFor(directory, [], ["w-1", "w-2"])
  const evaluation = manifest.windows.filter((window) => window.id !== "w-dev")
  const done = [resultOf("w-1", MODEL, "finding")]
  const pending = pendingWindows(evaluation, done, { model: MODEL, maxPromptBytes: CAP })
  expect(pending.map((window) => window.id)).toEqual(["w-2"])
  const otherModel = [resultOf("w-1", "m/b", "finding")]
  expect(pendingWindows(evaluation, otherModel, { model: MODEL, maxPromptBytes: CAP })).toHaveLength(2)
  expect(pendingWindows(evaluation, done, { model: MODEL, maxPromptBytes: CAP + 1 })).toHaveLength(2)
})

test("the manifest file is validated before any score", () => {
  const directory = scratch(SCRATCH_ROOT, "score-invalid")
  const path = writeManifest(directory, '{"schemaVersion":"x"}')
  expect(() => readManifest(path)).toThrowError()
})
