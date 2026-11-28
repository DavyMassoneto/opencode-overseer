import { Option, Schema } from "effect"
import { type HookRegistration, type OpenCodeHost } from "../types"
import { CONTEXT_HOOK, CORE_INSTRUCTIONS_KEY, EMPTY_TEXT, INSTRUCTIONS_MAX_CHARACTERS } from "./constants"
import { INSTRUCTION_METADATA } from "./schemas"
import { type ReviewInbox } from "./types"

export async function registerContextHook(
  host: OpenCodeHost,
  inbox: ReviewInbox,
): Promise<ReadonlyArray<HookRegistration>> {
  const registration = await host.session.hook(CONTEXT_HOOK, (context) => {
    if (inbox.children.has(context.sessionID)) {
      let text = EMPTY_TEXT
      for (const part of context.system) {
        const decoded = Schema.decodeUnknownOption(INSTRUCTION_METADATA)(part.metadata)
        if (Option.isSome(decoded)) {
          text += instructionsOf(decoded.value)
        }
      }
      inbox.instructions.set(context.sessionID, text.slice(0, INSTRUCTIONS_MAX_CHARACTERS))
    }
  })
  return [registration]
}

function instructionsOf(metadata: Schema.Schema.Type<typeof INSTRUCTION_METADATA>): string {
  let text = EMPTY_TEXT
  for (const entry of metadata.experimental.instructions) {
    if (entry.key === CORE_INSTRUCTIONS_KEY) {
      text += entry.text
    }
  }
  return text
}
