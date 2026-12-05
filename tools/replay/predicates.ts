import { resolve } from "node:path"
import { type ModelInfo } from "@opencode/client"
import { type ClosedWindow } from "#overseer/modules/review/public"
import { KNOWN_FLAGS, ONE, ZERO } from "./constants"
import { type JudgeModel } from "./evaluation"

export function hasEvidence(window: ClosedWindow, evidence: ReadonlyArray<string>): boolean {
  const identifiers = new Set<string>()
  identifiers.add(window.objectiveKey)
  for (const collected of window.events) {
    identifiers.add(collected.event.messageID)
  }
  let found = ZERO
  for (const identifier of evidence) {
    if (identifiers.has(identifier)) {
      found += ONE
    }
  }
  return found === evidence.length
}

export function isKnownFlag(flag: string): boolean {
  for (const known of KNOWN_FLAGS) {
    if (flag === known) {
      return true
    }
  }
  return false
}

export function isPositiveInteger(text: string): boolean {
  const value = Number(text)
  return Number.isInteger(value) && value > ZERO
}

export function hasModel(models: ReadonlyArray<ModelInfo>, model: JudgeModel): boolean {
  for (const info of models) {
    if (info.providerID === model.providerID && info.id === model.id) {
      return true
    }
  }
  return false
}

export function isSameDirectory(left: string, right: string): boolean {
  return resolve(left).toLowerCase() === resolve(right).toLowerCase()
}
