import { type OpenCodeEvent } from "@opencode/client"
import { type PluginOptionsEntry, type Scenario } from "../foreground"
import { type AgentConfiguration, type PermissionRule, type ProviderModel, type ProviderSettings } from "../opencode"

export interface GapScenarioInput {
  thresholdSeconds: number
  blockingCalls: number
  askedCommand: boolean
  middleModel: string
}

export interface GapScenario extends Scenario {
  askedCommand: string
}

export interface GapModels {
  "cc/claude-haiku-5-5": ProviderModel
  "cc/claude-sonnet-5-5": ProviderModel
}

export interface GapProvider {
  name: string
  env: ReadonlyArray<string>
  package: string
  settings: ProviderSettings
  models: GapModels
}

export interface GapProviderMap {
  omniroute: GapProvider
}

export interface GapAgentMap {
  "overseer-test-parent": AgentConfiguration
  "overseer-test-child": AgentConfiguration
  "overseer-test-middle": AgentConfiguration
}

export interface GapExperimental {
  subagent_depth: number
}

export interface GapConfiguration {
  experimental: GapExperimental
  plugins: ReadonlyArray<PluginOptionsEntry>
  model: string
  permissions: ReadonlyArray<PermissionRule>
  agents: GapAgentMap
  providers: GapProviderMap
  snapshots: boolean
}

export interface RecordedEntry {
  index: number
  at: number
  event: OpenCodeEvent
}
