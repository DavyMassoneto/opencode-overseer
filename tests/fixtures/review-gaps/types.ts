import { type ScratchLayout } from "../isolation"
import {
  type AgentMap,
  type EventStream,
  type OmnirouteModels,
  type PermissionRule,
  type RunningServer,
} from "../opencode"
import { type ReviewPluginOptions, type ReviewSettings } from "../review"
import { type FixtureCommand, type ReleasePipe } from "../windows"

/**
 * Where the judge model lives.
 * - "agents": the same provider (and credential) as the test agents.
 * - "fictitious-key": a second provider whose key is a made-up value that exists only in this private server.
 */
export type JudgeProvider = "agents" | "fictitious-key"

export interface ReviewGapInput {
  thresholdSeconds: number
  foregroundEnabled: boolean
  review: ReviewSettings
  fixtureCount: number
  judgeProvider: JudgeProvider
}

export interface ReviewGapProviderSettings {
  baseURL: string
}

export interface ReviewGapProvider {
  name: string
  env: ReadonlyArray<string>
  package: string
  settings: ReviewGapProviderSettings
  models: OmnirouteModels
}

export interface ReviewGapProviders {
  omniroute: ReviewGapProvider
  "omniroute-fictitious"?: ReviewGapProvider
}

export interface ReviewGapPluginEntry {
  package: string
  options: ReviewPluginOptions
}

export interface ReviewGapConfiguration {
  plugins: ReadonlyArray<ReviewGapPluginEntry>
  model: string
  permissions: ReadonlyArray<PermissionRule>
  agents: AgentMap
  providers: ReviewGapProviders
  snapshots: boolean
}

export interface ReviewReport {
  evidence: ReadonlyArray<string>
  text: string
}

export interface ReviewGapScenario {
  server: RunningServer
  stream: EventStream
  layout: ScratchLayout
  fixtures: ReadonlyArray<FixtureCommand>
  pipes: ReadonlyArray<ReleasePipe>
  close(): Promise<void>
}
