import { type ScratchLayout } from "../isolation"
import { type AgentMap, type EventStream, type PermissionRule, type ProviderMap, type RunningServer } from "../opencode"
import { type FixtureCommand, type ReleasePipe } from "../windows"

export type ScenarioPluginOptions = ForegroundPluginOptions | ProbePluginOptions

export interface PluginOptionsEntry {
  package: string
  options?: ScenarioPluginOptions
}

export interface ProbePluginOptions {
  directory: string
}

export interface ForegroundPluginOptions {
  foreground: ForegroundSettings
}

export interface ForegroundSettings {
  enabled: boolean
  thresholdSeconds: number
}

export interface ScenarioConfiguration {
  plugins: ReadonlyArray<PluginOptionsEntry>
  model: string
  permissions: ReadonlyArray<PermissionRule>
  agents: AgentMap
  providers: ProviderMap
  snapshots: boolean
}

export interface ScenarioInput {
  thresholdSeconds: number
  enabled: boolean
  childMayDelegate: boolean
  blockingCalls: number
}

export interface ScenarioRequest {
  directory: string
  title: string
  agent: string
  metadata?: ScenarioMetadata
}

export interface ScenarioMetadata {
  overseerProbeWake: string
}

export interface NoticeEvent {
  sessionID: string
  at: number
  text: string
}

export interface Scenario {
  server: RunningServer
  stream: EventStream
  layout: ScratchLayout
  fixtures: ReadonlyArray<FixtureCommand>
  pipes: ReadonlyArray<ReleasePipe>
  close(): Promise<void>
}

export interface StreamNoticeOptions {
  stream: EventStream
  description: string
  sessionID: string
}
