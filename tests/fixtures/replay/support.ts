import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join, relative } from "node:path"
import { type ClosedWindow, initialWorkState, type ReviewEvent, reduceWork } from "#overseer/modules/review/public"
import {
  closeDatabase,
  type EpisodeInput,
  type EpisodeMatch,
  type FreezeRequest,
  openDatabase,
  type ProjectedChild,
  projectChild,
  type ReplayWindow,
  readChildSessions,
  replayWindows,
} from "#tools/replay"
import { FIXTURE_CUTOFF, FIXTURE_THRESHOLDS } from "./sqlite-fixture"

export interface OrderedWindow {
  id: string
  key: string
}

export function scratch(root: string, label: string): string {
  mkdirSync(root, { recursive: true })
  return mkdtempSync(join(root, `${label}-`))
}

export function projectedChildren(databasePath: string): ReadonlyArray<ProjectedChild> {
  const database = openDatabase(databasePath)
  const sessions = readChildSessions(database)
  closeDatabase(database)
  return sessions.map((session) => projectChild(session, FIXTURE_CUTOFF))
}

export function childProjection(databasePath: string, childID: string): ProjectedChild {
  for (const child of projectedChildren(databasePath)) {
    if (child.childID === childID) {
      return child
    }
  }
  throw new Error("the fixture child is missing")
}

export function fixtureWindows(databasePath: string): ReadonlyArray<ReplayWindow> {
  const windows: Array<ReplayWindow> = []
  for (const child of projectedChildren(databasePath)) {
    windows.push(...replayWindows(child, FIXTURE_THRESHOLDS))
  }
  return windows
}

export function referenceWindows(events: ReadonlyArray<ReviewEvent>): ReadonlyArray<ClosedWindow> {
  const windows: Array<ClosedWindow> = []
  let state = initialWorkState(FIXTURE_THRESHOLDS)
  for (const event of events) {
    const next = reduceWork(state, event)
    if (next.windows !== state.windows && next.windows.length > 0) {
      const closed = next.windows[next.windows.length - 1]
      if (closed) {
        windows.push(closed)
      }
    }
    state = next
  }
  return windows
}

export function episodesFile(directory: string, episodes: ReadonlyArray<EpisodeInput>): string {
  const path = join(directory, "episodes.json")
  writeFileSync(path, JSON.stringify({ episodes }), "utf8")
  return path
}

export function freezeRequest(scratchPath: string, databasePath: string, episodesPath: string): FreezeRequest {
  return {
    databasePath,
    scratchPath,
    cutoff: FIXTURE_CUTOFF,
    episodesPath,
    maxPromptBytes: [4096],
    thresholds: FIXTURE_THRESHOLDS,
  }
}

export function bytesHash(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex")
}

export function filesUnder(root: string): ReadonlyArray<string> {
  const names: Array<string> = []
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) {
      names.push(relative(root, join(entry.parentPath, entry.name)))
    }
  }
  return names.sort()
}

export function matchOf(matches: ReadonlyArray<EpisodeMatch>, label: string): EpisodeMatch {
  for (const match of matches) {
    if (match.episode.label === label) {
      return match
    }
  }
  throw new Error("the fixture episode is missing")
}

export function byKey(left: OrderedWindow, right: OrderedWindow): number {
  if (left.key < right.key) {
    return -1
  }
  if (left.key > right.key) {
    return 1
  }
  return 0
}
