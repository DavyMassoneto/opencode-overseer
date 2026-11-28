import { type ScratchLayout } from "../isolation"
import { type AgentMap, type EventStream, type PermissionRule, type ProviderMap, type RunningServer } from "../opencode"
import { type FixtureCommand, type ReleasePipe } from "../windows"

export interface ReviewSettings {
  enabled: boolean
  model: string
  workTokens: number
  toolCalls: number
  maxPromptBytes: number
  maxNoticesPerObjective: number
}

export interface ReviewForegroundSettings {
  enabled: boolean
  thresholdSeconds: number
}

export interface ReviewPluginOptions {
  foreground: ReviewForegroundSettings
  review: ReviewSettings
}

export interface ReviewPluginEntry {
  package: string
  options?: ReviewPluginOptions
}

export interface ReviewScenarioConfiguration {
  plugins: ReadonlyArray<ReviewPluginEntry>
  model: string
  permissions: ReadonlyArray<PermissionRule>
  agents: AgentMap
  providers: ProviderMap
  snapshots: boolean
}

export interface ReviewScenarioInput {
  thresholdSeconds: number
  foregroundEnabled: boolean
  review: ReviewSettings
}

export interface ReviewScenario {
  server: RunningServer
  stream: EventStream
  layout: ScratchLayout
  fixture: FixtureCommand
  pipe: ReleasePipe
  close(): Promise<void>
}
