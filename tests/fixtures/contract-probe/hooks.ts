import { type SystemPart } from "@opencode/ai/effect"
import { INSTRUCTION_CANARY, KIND_AFTER, KIND_BEFORE, KIND_CONTEXT, KIND_IDLE } from "./constants"
import { emitRecord, ignoreFailure, probeWake } from "./probes"
import { emptyFields, type InstructionPair, type InstructionStamp, type MetadataBag, type ProbeRuntime } from "./types"

function instructionTexts(metadata: MetadataBag): ReadonlyArray<InstructionPair> {
  const experimental = metadata.experimental
  if (!experimental || typeof experimental !== "object" || !("instructions" in experimental)) {
    return []
  }
  const instructions = experimental.instructions
  if (!Array.isArray(instructions)) {
    return []
  }
  const pairs: Array<InstructionPair> = []
  for (const entry of instructions) {
    if (!entry || typeof entry !== "object" || !("key" in entry) || !("text" in entry)) {
      continue
    }
    pairs.push({ key: String(entry.key), text: String(entry.text) })
  }
  return pairs
}

function findInstruction(system: ReadonlyArray<SystemPart>): InstructionStamp {
  const stamp: InstructionStamp = { hasText: null, key: null }
  for (const part of system) {
    const metadata = part.metadata
    if (!metadata) {
      continue
    }
    for (const pair of instructionTexts(metadata)) {
      if (pair.text.includes(INSTRUCTION_CANARY)) {
        stamp.hasText = true
        stamp.key = pair.key
      }
    }
  }
  return stamp
}

export async function registerHooks(runtime: ProbeRuntime): Promise<void> {
  await runtime.host.tool.hook("execute.before", (input) => {
    const fields = emptyFields()
    fields.kind = KIND_BEFORE
    fields.sessionID = input.sessionID
    fields.messageID = input.messageID
    fields.callID = input.id
    fields.tool = input.tool
    fields.codemode = input.codemode
    const payload = input.input
    if (payload && typeof payload === "object" && "background" in payload) {
      fields.background = typeof payload.background === "boolean" ? payload.background : false
    }
    if (payload && typeof payload === "object" && "command" in payload) {
      fields.text = String(payload.command).slice(0, 240)
    }
    emitRecord(runtime, fields)
  })
  await runtime.host.tool.hook("execute.after", (input) => {
    const fields = emptyFields()
    fields.kind = KIND_AFTER
    fields.sessionID = input.sessionID
    fields.messageID = input.messageID
    fields.callID = input.id
    fields.tool = input.tool
    fields.codemode = input.codemode
    fields.status = input.status
    if (input.status === "error") {
      fields.text = input.error.message.slice(0, 300)
    }
    emitRecord(runtime, fields)
  })
  await runtime.host.session.hook("experimental.idle", (idle) => {
    const fields = emptyFields()
    fields.kind = KIND_IDLE
    fields.sessionID = idle.sessionID
    fields.count = idle.background.length
    fields.text = idle.background.map((entry) => entry.kind).join(",")
    emitRecord(runtime, fields)
    probeWake(runtime, idle.sessionID).catch(ignoreFailure)
  })
  await runtime.host.session.hook("context", (request) => {
    const stamp = findInstruction(request.system)
    const fields = emptyFields()
    fields.kind = KIND_CONTEXT
    fields.sessionID = request.sessionID
    fields.text = String(request.messages.length)
    fields.instructionText = stamp.hasText
    fields.instructionKey = stamp.key
    emitRecord(runtime, fields)
  })
}
