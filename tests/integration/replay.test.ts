import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { expect, test } from "vitest"
import {
  collectWindows,
  type EpisodeInput,
  ERROR_MANIFEST_EXISTS,
  freeze,
  matchEpisodes,
  replayWindows,
  selectSamples,
  sha256Hex,
} from "#tools/replay"
import {
  byKey,
  bytesHash,
  CALL_A,
  childProjection,
  closeReplayDatabase,
  episodesFile,
  FIXTURE_THRESHOLDS,
  filesUnder,
  fixtureWindows,
  freezeRequest,
  MESSAGE_CORRECTION_A,
  MESSAGE_DELEGATION_A,
  MESSAGE_LATE_A,
  MESSAGE_STEP_A,
  MESSAGE_STEP_A2,
  matchOf,
  projectedChildren,
  referenceWindows,
  SCRATCH_ROOT,
  SESSION_CHILD_A,
  scratch,
  writeReplayFixture,
} from "../fixtures"

test("the cutoff drops the row written after it", () => {
  const fixture = writeReplayFixture(scratch(SCRATCH_ROOT, "cutoff"))
  closeReplayDatabase(fixture)
  const child = childProjection(fixture.path, SESSION_CHILD_A)
  expect(child.tally.messages).toBe(8)
  expect(child.tally.messagesAfterCutoff).toBe(1)
  expect(child.events.length).toBe(11)
  expect(projectedChildren(fixture.path).length).toBe(2)
})

test("the projected events follow the stored seq and ordinal order", () => {
  const fixture = writeReplayFixture(scratch(SCRATCH_ROOT, "order"))
  closeReplayDatabase(fixture)
  const child = childProjection(fixture.path, SESSION_CHILD_A)
  const kinds = child.events.map((event) => event.kind)
  expect(kinds).toEqual([
    "inbox-enqueued",
    "inbox-delivered",
    "text-finished",
    "tool-finished",
    "step-ended",
    "compaction-finished",
    "inbox-enqueued",
    "inbox-delivered",
    "text-finished",
    "step-ended",
    "idle",
  ])
  const tool = child.events[3]
  if (tool?.kind !== "tool-finished") {
    throw new Error("the fixture tool call is missing")
  }
  expect(tool.callID).toBe(CALL_A)
  expect(tool.status).toBe("completed")
})

test("a synthetic message does not start an objective", () => {
  const fixture = writeReplayFixture(scratch(SCRATCH_ROOT, "synthetic"))
  closeReplayDatabase(fixture)
  const child = childProjection(fixture.path, SESSION_CHILD_A)
  expect(child.tally.syntheticMessages).toBe(1)
  const windows = replayWindows(child, FIXTURE_THRESHOLDS)
  expect(windows.map((window) => window.objectiveKey)).toEqual([MESSAGE_DELEGATION_A, MESSAGE_CORRECTION_A])
})

test("the windows equal the production reducer over the same events", () => {
  const fixture = writeReplayFixture(scratch(SCRATCH_ROOT, "reducer"))
  closeReplayDatabase(fixture)
  const child = childProjection(fixture.path, SESSION_CHILD_A)
  const reference = referenceWindows(child.events)
  expect(reference.length).toBe(2)
  expect(collectWindows(child.events, FIXTURE_THRESHOLDS)).toEqual(reference)
  expect(replayWindows(child, FIXTURE_THRESHOLDS).map((window) => window.window)).toEqual(reference)
})

test("sampling is deterministic by hash and reports the shortfall", () => {
  const fixture = writeReplayFixture(scratch(SCRATCH_ROOT, "sample"))
  closeReplayDatabase(fixture)
  const windows = fixtureWindows(fixture.path)
  expect(windows.length).toBe(3)
  const ordered = windows.map((window) => ({
    id: window.id,
    key: sha256Hex(`vigia-v1|${window.childID}|${window.objectiveKey}|${window.finalStep}`),
  }))
  ordered.sort(byKey)
  const first = selectSamples(windows, [])
  const second = selectSamples(windows, [])
  expect(first.development.map((window) => window.id)).toEqual(ordered.map((item) => item.id))
  expect(second.development.map((window) => window.id)).toEqual(ordered.map((item) => item.id))
  expect(first.developmentShortfall).toBe(17)
  expect(first.evaluationShortfall).toBe(60)
})

test("an episode maps to its first containing window and an uncovered one is reported", () => {
  const fixture = writeReplayFixture(scratch(SCRATCH_ROOT, "episode"))
  closeReplayDatabase(fixture)
  const windows = fixtureWindows(fixture.path)
  const episodes: ReadonlyArray<EpisodeInput> = [
    { label: "covered", child: SESSION_CHILD_A, evidence: [MESSAGE_STEP_A2] },
    { label: "uncovered", child: SESSION_CHILD_A, evidence: [MESSAGE_LATE_A] },
  ]
  const matches = matchEpisodes(episodes, windows)
  const covered = matchOf(matches, "covered")
  const window = covered.window
  const first = windows[0]
  if (!window || !first) {
    throw new Error("the fixture window is missing")
  }
  expect(covered.status).toBe("covered")
  expect(window.finalStep).toBe(MESSAGE_STEP_A2)
  expect(window.id).not.toBe(first.id)
  expect(first.finalStep).toBe(MESSAGE_STEP_A)
  const uncovered = matchOf(matches, "uncovered")
  expect(uncovered.window).toBeNull()
  expect(uncovered.status).toBe("not-covered")
})

test("freezing twice with the same inputs gives byte-identical files", () => {
  const fixture = writeReplayFixture(scratch(SCRATCH_ROOT, "freeze-fixture"))
  closeReplayDatabase(fixture)
  const episodesPath = episodesFile(scratch(SCRATCH_ROOT, "freeze-episodes"), [
    { label: "step", child: SESSION_CHILD_A, evidence: [MESSAGE_STEP_A] },
  ])
  const firstScratch = scratch(SCRATCH_ROOT, "freeze-first")
  const secondScratch = scratch(SCRATCH_ROOT, "freeze-second")
  const first = freeze(freezeRequest(firstScratch, fixture.path, episodesPath))
  const second = freeze(freezeRequest(secondScratch, fixture.path, episodesPath))
  const names = filesUnder(firstScratch)
  expect(names).toEqual(filesUnder(secondScratch))
  for (const name of names) {
    expect(readFileSync(join(firstScratch, name))).toEqual(readFileSync(join(secondScratch, name)))
  }
  expect(first.windows).toBe(3)
  expect(second.prompts).toBe(3)
})

test("an existing manifest is refused", () => {
  const fixture = writeReplayFixture(scratch(SCRATCH_ROOT, "refuse-fixture"))
  closeReplayDatabase(fixture)
  const episodesPath = episodesFile(scratch(SCRATCH_ROOT, "refuse-episodes"), [
    { label: "step", child: SESSION_CHILD_A, evidence: [MESSAGE_STEP_A] },
  ])
  const target = scratch(SCRATCH_ROOT, "refuse-target")
  freeze(freezeRequest(target, fixture.path, episodesPath))
  expect(() => freeze(freezeRequest(target, fixture.path, episodesPath))).toThrowError(ERROR_MANIFEST_EXISTS)
})

test("the database file is unchanged after the read-only freeze", () => {
  const directory = scratch(SCRATCH_ROOT, "readonly-fixture")
  const fixture = writeReplayFixture(directory)
  closeReplayDatabase(fixture)
  const before = bytesHash(fixture.path)
  const listing = readdirSync(directory).sort()
  const episodesPath = episodesFile(scratch(SCRATCH_ROOT, "readonly-episodes"), [
    { label: "step", child: SESSION_CHILD_A, evidence: [MESSAGE_STEP_A] },
  ])
  freeze(freezeRequest(scratch(SCRATCH_ROOT, "readonly-target"), fixture.path, episodesPath))
  expect(bytesHash(fixture.path)).toBe(before)
  expect(readdirSync(directory).sort()).toEqual(listing)
})
