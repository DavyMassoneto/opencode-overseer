import { Schema } from "effect"
import { type Observation } from "#overseer/modules"
import { RUNNING_STATUS, STATUS_KEY, TOOL_AFTER_HOOK, TOOL_BEFORE_HOOK } from "../constants"
import { type ForegroundObserver, type HookRegistration, type OpenCodeHost } from "../types"
import { SHELL_INPUT_PAYLOAD } from "./schemas"

export async function registerToolHooks(
  host: OpenCodeHost,
  observer: ForegroundObserver,
): Promise<ReadonlyArray<HookRegistration>> {
  const before = await host.tool.hook(TOOL_BEFORE_HOOK, (input) => {
    const observation: Observation = {
      kind: "tool-before",
      at: Date.now(),
      sessionID: input.sessionID,
      messageID: input.messageID,
      callID: input.id,
      tool: input.tool,
      codemode: input.codemode,
    }
    try {
      const payload = Schema.decodeUnknownSync(SHELL_INPUT_PAYLOAD)(input.input)
      observation.background = payload.background === true
    } catch {
      observation.background = false
    }
    observer.observe(observation)
  })
  const after = await host.tool.hook(TOOL_AFTER_HOOK, (input) => {
    const observation: Observation = {
      kind: input.status === "completed" ? "tool-success" : "tool-failed",
      at: Date.now(),
      sessionID: input.sessionID,
      messageID: input.messageID,
      callID: input.id,
      status: input.status,
    }
    if (input.status === "completed") {
      const metadata = input.result.metadata
      const status = metadata ? metadata[STATUS_KEY] : null
      observation.promotion = status === RUNNING_STATUS
    }
    observer.observe(observation)
  })
  return [before, after]
}
