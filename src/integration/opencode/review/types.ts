import { type JudgePort, type ReviewModel, type ReviewSession } from "#overseer/modules"
import { type HookRegistration, type PluginEvent } from "../types"

export type MaybeSessionID = string | null

export type LivenessCheck = () => boolean

export type InboxSourceName = "user" | "synthetic" | "automation"

export interface PendingText {
  source: InboxSourceName
  text: string
}

export interface PendingTool {
  sessionID: string
  messageID: string
  tool: string
  input: string
}

export interface ReviewInbox {
  children: Set<string>
  texts: Map<string, PendingText>
  tools: Map<string, PendingTool>
  instructions: Map<string, string>
}

export interface ToolContentLike {
  type: string
  text?: string
}

export interface ReviewEventSink {
  consume(event: PluginEvent, directory: string): void
  idle(sessionID: string): void
}

export type MaybeReviewSink = ReviewEventSink | null

export interface ReviewIntegration {
  session: ReviewSession
  sink: ReviewEventSink
  register(): Promise<ReadonlyArray<HookRegistration>>
}

export interface GateWaiter {
  wake(): void
}

export interface ModelGate {
  state: string
  attempts: number
  waiters: Array<GateWaiter>
}

export interface JudgeWiring {
  port: JudgePort
  modelUpdated(): void
}

export interface JudgePromptRequest {
  model: ReviewModel
  prompt: string
}
