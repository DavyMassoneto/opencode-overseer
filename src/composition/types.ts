import { type Plugin } from "@opencode/plugin"
import { type ReviewIntegration } from "#overseer/integration"
import { type Foreground } from "#overseer/modules"

export type OverseerHost = Plugin.Context

export type OverseerCleanup = Plugin.Cleanup

export type MaybeReviewIntegration = ReviewIntegration | null

export type MaybeForeground = Foreground | null

export type StopTask = () => void

export interface OverseerLifecycle {
  stopped: boolean
  tasks: Array<StopTask>
}
