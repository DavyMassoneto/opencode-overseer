import { type Plugin } from "@opencode/plugin"
import { type Observation } from "#overseer/modules"

export type OpenCodeHost = Plugin.Context

export type MaybeText = string | null

export type MaybeObservation = Observation | null

export type HookRegistration = Awaited<ReturnType<OpenCodeHost["tool"]["hook"]>>

export type PluginEventStream = ReturnType<OpenCodeHost["event"]["subscribe"]>

export type PluginEvent = PluginEventStream extends AsyncIterable<infer T> ? T : never

export interface EventReader {
  close(): void
}

export type UnloadHandler = () => void

export interface ForegroundObserver {
  observe(observation: Observation): void
}
