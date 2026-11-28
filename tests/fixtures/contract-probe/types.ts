import { type SystemPart } from "@opencode/ai/effect"
import {
  type SessionMessageAssistantReasoning,
  type SessionMessageAssistantText,
  type SessionMessageAssistantTool,
} from "@opencode/client"
import { type Plugin } from "@opencode/plugin"

export type AssistantContent =
  | SessionMessageAssistantText
  | SessionMessageAssistantReasoning
  | SessionMessageAssistantTool

export type MaybeText = string | null

export type MaybeFlag = boolean | null

export type MaybeCount = number | null

export interface ProbeOptions {
  directory: string
}

export interface ProbeFields {
  kind: string
  sessionID: MaybeText
  messageID: MaybeText
  callID: MaybeText
  tool: MaybeText
  codemode: MaybeFlag
  status: MaybeText
  shellID: MaybeText
  background: MaybeFlag
  partStatus: MaybeText
  partFound: MaybeFlag
  instructionText: MaybeFlag
  instructionKey: MaybeText
  workspaceID: MaybeText
  text: MaybeText
  errorTag: MaybeText
  count: MaybeCount
}

export interface ProbeRecord extends ProbeFields {
  instance: string
  location: string
  at: number
}

export interface ProbeRuntime {
  host: Plugin.Context
  directory: string
  instance: string
  location: string
}

export interface InstructionStamp {
  hasText: MaybeFlag
  key: MaybeText
}

export type MetadataBag = NonNullable<SystemPart["metadata"]>

export interface InstructionPair {
  key: string
  text: string
}

export function emptyFields(): ProbeFields {
  return {
    kind: "",
    sessionID: null,
    messageID: null,
    callID: null,
    tool: null,
    codemode: null,
    status: null,
    shellID: null,
    background: null,
    partStatus: null,
    partFound: null,
    instructionText: null,
    instructionKey: null,
    workspaceID: null,
    text: null,
    errorTag: null,
    count: null,
  }
}
