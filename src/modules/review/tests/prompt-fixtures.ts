import {
  type BuiltPrompt,
  type ClosedWindow,
  type CollectedEvent,
  type PreviousFinding,
  type PromptInput,
  type PromptResult,
  type ReviewWorkState,
} from "../internal"

export const BLOCK_OPEN = "{"

export function toolEvent(
  ref: string,
  messageID: string,
  tool: string,
  input: string,
  status: string,
  output: string,
): CollectedEvent {
  return { ref, event: { kind: "tool-call", messageID, callID: `call-${ref}`, tool, input, status, output } }
}

export function textEvent(ref: string, messageID: string, text: string): CollectedEvent {
  return { ref, event: { kind: "assistant-text", messageID, text } }
}

export function failedEvent(ref: string, messageID: string, detail: string): CollectedEvent {
  return { ref, event: { kind: "failed-step", messageID, stepID: `step-${ref}`, detail } }
}

export function noticeEvent(ref: string, messageID: string, callID: string, text: string): CollectedEvent {
  return { ref, event: { kind: "foreground-notice", messageID, callID, text } }
}

export function windowOf(initial: string, latest: string, events: ReadonlyArray<CollectedEvent>): ClosedWindow {
  return { objectiveKey: "msg_objective-1", initial, latest, events, reason: "threshold" }
}

export function inputOf(
  window: ClosedWindow,
  maxPromptBytes: number,
  findings: ReadonlyArray<PreviousFinding>,
  instructions: string,
): PromptInput {
  return { window, maxPromptBytes, findings, instructions }
}

export function builtOf(result: PromptResult): BuiltPrompt {
  if (result.kind === "built") {
    return result
  }
  throw new Error("the window produced no prompt")
}

export function firstWindow(state: ReviewWorkState): ClosedWindow {
  const window = state.windows[0]
  if (window) {
    return window
  }
  throw new Error("the state closed no window")
}

export function jsonBlockOf(prompt: string): string {
  return prompt.slice(prompt.indexOf(BLOCK_OPEN))
}
