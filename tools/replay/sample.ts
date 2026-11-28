import {
  DEVELOPMENT_SAMPLE_SIZE,
  EVALUATION_SAMPLE_SIZE,
  KEY_SEPARATOR,
  ORDER_AFTER,
  ORDER_BEFORE,
  ORDER_SAME,
  STATUS_COVERED,
  STATUS_NOT_COVERED,
  ZERO,
} from "./constants"
import { orderingKeyOf } from "./manifest"
import { hasEvidence } from "./predicates"
import {
  type EpisodeInput,
  type EpisodeMatch,
  type MaybeReplayWindow,
  type ReplayWindow,
  type SampleSelection,
} from "./types"

export function selectSamples(
  windows: ReadonlyArray<ReplayWindow>,
  episodeWindows: ReadonlyArray<ReplayWindow>,
): SampleSelection {
  const episodeIDs = idsOf(episodeWindows)
  const eligible = windows.filter((window) => !episodeIDs.has(window.id)).toSorted(compareWindows)
  const development = pickWindows(eligible, DEVELOPMENT_SAMPLE_SIZE, new Set<string>())
  const developmentIDs = idsOf(development)
  const remaining = eligible.filter((window) => !developmentIDs.has(window.id))
  const evaluation = pickWindows(remaining, EVALUATION_SAMPLE_SIZE, familiesOf(development))
  return {
    development,
    evaluation,
    episodeWindows,
    developmentShortfall: DEVELOPMENT_SAMPLE_SIZE - development.length,
    evaluationShortfall: EVALUATION_SAMPLE_SIZE - evaluation.length,
    evaluationChildren: idsOf(evaluation).size,
    evaluationParents: parentsOf(evaluation).size,
  }
}

function pickWindows(
  ordered: ReadonlyArray<ReplayWindow>,
  count: number,
  taken: ReadonlySet<string>,
): ReadonlyArray<ReplayWindow> {
  const families = new Set<string>(taken)
  const picked: Array<ReplayWindow> = []
  const pickedIDs = new Set<string>()
  for (const window of ordered) {
    if (picked.length < count && !families.has(familyOf(window))) {
      picked.push(window)
      pickedIDs.add(window.id)
      families.add(familyOf(window))
    }
  }
  for (const window of ordered) {
    if (picked.length < count && !pickedIDs.has(window.id)) {
      picked.push(window)
      pickedIDs.add(window.id)
    }
  }
  return picked
}

function compareWindows(left: ReplayWindow, right: ReplayWindow): number {
  const leftKey = orderingKeyOf(left)
  const rightKey = orderingKeyOf(right)
  if (leftKey < rightKey) {
    return ORDER_BEFORE
  }
  if (leftKey > rightKey) {
    return ORDER_AFTER
  }
  return ORDER_SAME
}

function familyOf(window: ReplayWindow): string {
  return window.childID + KEY_SEPARATOR + window.objectiveKey
}

function idsOf(windows: ReadonlyArray<ReplayWindow>): ReadonlySet<string> {
  const identifiers = new Set<string>()
  for (const window of windows) {
    identifiers.add(window.id)
  }
  return identifiers
}

function familiesOf(windows: ReadonlyArray<ReplayWindow>): ReadonlySet<string> {
  const families = new Set<string>()
  for (const window of windows) {
    families.add(familyOf(window))
  }
  return families
}

function parentsOf(windows: ReadonlyArray<ReplayWindow>): ReadonlySet<string> {
  const parents = new Set<string>()
  for (const window of windows) {
    parents.add(window.parentID)
  }
  return parents
}

export function excludedCount(windows: ReadonlyArray<ReplayWindow>, selection: SampleSelection): number {
  const used = new Set<string>(idsOf(selection.development))
  for (const identifier of idsOf(selection.evaluation)) {
    used.add(identifier)
  }
  for (const identifier of idsOf(selection.episodeWindows)) {
    used.add(identifier)
  }
  let remaining = ZERO
  for (const window of windows) {
    if (!used.has(window.id)) {
      remaining += 1
    }
  }
  return remaining
}

export function overlapCount(
  development: ReadonlyArray<ReplayWindow>,
  evaluation: ReadonlyArray<ReplayWindow>,
): number {
  const developmentIDs = idsOf(development)
  let shared = ZERO
  for (const window of evaluation) {
    if (developmentIDs.has(window.id)) {
      shared += 1
    }
  }
  return shared
}

export function matchEpisodes(
  episodes: ReadonlyArray<EpisodeInput>,
  windows: ReadonlyArray<ReplayWindow>,
): ReadonlyArray<EpisodeMatch> {
  const matches: Array<EpisodeMatch> = []
  for (const episode of episodes) {
    const window = firstWindowOf(windows, episode)
    matches.push({ episode, window, status: window ? STATUS_COVERED : STATUS_NOT_COVERED })
  }
  return matches
}

function firstWindowOf(windows: ReadonlyArray<ReplayWindow>, episode: EpisodeInput): MaybeReplayWindow {
  for (const window of windows) {
    if (window.childID === episode.child && hasEvidence(window.window, episode.evidence)) {
      return window
    }
  }
  return null
}
