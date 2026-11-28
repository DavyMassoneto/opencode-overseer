import { type Plugin } from "@opencode/plugin"
import { type ReviewIntegration } from "#vigia/integration"

export type VigiaHost = Plugin.Context

export type VigiaCleanup = Plugin.Cleanup

export type MaybeReviewIntegration = ReviewIntegration | null

export type StopTask = () => void

export interface VigiaLifecycle {
  stopped: boolean
  tasks: Array<StopTask>
}
