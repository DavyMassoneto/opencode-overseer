import { type ForegroundOptions, type ReviewModel } from "#overseer/modules"

export type ResolutionKind = "resolved" | "rejected"

export interface Resolution {
  kind: ResolutionKind
  options: ForegroundOptions
  reason: string
}

export type ReviewResolutionKind = "active" | "inactive" | "rejected"

export type ReviewResultKind = "inactive" | "rejected"

export type MaybeReviewValues = ReviewOptionsValues | null

export type MaybeKey = string | null

export type MaybeString = string | null

export interface ReviewOptionsValues {
  model: ReviewModel
  workTokens: number
  toolCalls: number
  maxPromptBytes: number
  maxNoticesPerObjective: number
}

export interface ReviewResolution {
  kind: ReviewResolutionKind
  options: MaybeReviewValues
  key: MaybeKey
  reason: string
}

export interface NumberField {
  valid: boolean
  value: number
}

export interface BooleanField {
  valid: boolean
  value: boolean
}

export interface TextField {
  valid: boolean
  value: string
}

export interface ModelField {
  valid: boolean
  providerID: string
  modelID: string
}
