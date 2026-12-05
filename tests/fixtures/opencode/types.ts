import { type ChildProcess } from "node:child_process"
import { type OpenCodeClient, type OpenCodeEvent, type ServerInfo, type SessionMetadata } from "@opencode/client"
import { type EnvironmentEntry, type MaybeString } from "../isolation"

export type PermissionEffect = "allow" | "deny" | "ask"

export type AgentMode = "primary" | "subagent" | "all"

export interface PermissionRule {
  action: string
  resource: string
  effect: PermissionEffect
}

export interface PluginEntryOptions {
  directory: string
}

export interface PluginEntry {
  package: string
  options?: PluginEntryOptions
}

export interface AgentConfiguration {
  description: string
  mode: AgentMode
  model: string
  permissions: ReadonlyArray<PermissionRule>
}

export interface ModelLimit {
  context: number
  output: number
}

export interface ProviderModel {
  name: string
  package: string
  limit: ModelLimit
}

export interface OmnirouteModels {
  "cc/claude-haiku-5-5": ProviderModel
  "opencode-go/deepseek-v4.1-flash": ProviderModel
}

export interface ProviderSettings {
  baseURL: string
}

export interface ProviderConfiguration {
  name: string
  env: ReadonlyArray<string>
  package: string
  settings: ProviderSettings
  models: OmnirouteModels
}

export interface ProviderMap {
  omniroute: ProviderConfiguration
}

export interface AgentMap {
  "overseer-test-parent": AgentConfiguration
  "overseer-test-child": AgentConfiguration
}

export interface TestConfiguration {
  plugins: ReadonlyArray<PluginEntry>
  model: string
  permissions: ReadonlyArray<PermissionRule>
  agents: AgentMap
  providers: ProviderMap
  snapshots: boolean
}

export interface ConfigurationInput {
  pluginDirectory: string
  probeDirectory: string
  probeRecords: string
  baseUrl: string
  fixtureCommands: ReadonlyArray<string>
}

export interface ServerInput {
  binaryPath: string
  cwd: string
  port: number
  environment: ReadonlyArray<EnvironmentEntry>
}

export interface ListeningAddress {
  baseUrl: string
  password: string
}

export interface CommandResult {
  code: number
  stdout: string
  stderr: string
}

export interface RunningServer {
  baseUrl: string
  password: string
  info: ServerInfo
  client: OpenCodeClient
  child: ChildProcess
  pid: number
}

export interface RecordedEvent {
  event: OpenCodeEvent
  at: number
}

export type EventPredicate = (event: OpenCodeEvent) => boolean

export interface Waiter {
  predicate: EventPredicate
  label: string
  resolve(event: OpenCodeEvent): void
  reject(error: Error): void
}

export type MaybeEvent = OpenCodeEvent | null

export type MaybeAddress = ListeningAddress | null

export interface ListeningState {
  baseUrl: MaybeString
  password: MaybeString
}

export interface EventStream {
  events: Array<RecordedEvent>
  waitFor(predicate: EventPredicate, label: string): Promise<OpenCodeEvent>
  close(): Promise<void>
}

export interface ModelReference {
  providerID: string
  id: string
}

export interface SessionSetup {
  directory: string
  title: string
  agent: string
  metadata?: SessionMetadata
}
