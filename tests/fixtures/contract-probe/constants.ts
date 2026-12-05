import { Schema } from "effect"

export const PROBE_PLUGIN_ID = "davy121.overseer.contract-probe"

export const PROBE_OPTIONS = Schema.Struct({
  directory: Schema.String,
})

export const INSTANCE_BYTES = 6

export const KIND_SETUP = "setup"
export const KIND_DISPOSE = "dispose"
export const KIND_BEFORE = "hook.execute.before"
export const KIND_AFTER = "hook.execute.after"
export const KIND_CONTEXT = "hook.context"
export const KIND_EVENT_PREFIX = "event:"
export const KIND_CONTEXT_PROBE = "probe.context"
export const KIND_IDLE = "hook.idle"
export const KIND_SYNTHETIC = "probe.synthetic"
export const KIND_GENERATE = "probe.generate.text"
export const KIND_GENERATE_FAILURE = "probe.generate.failure"
export const KIND_MODELS = "probe.models"

export const WAKE_METADATA_KEY = "overseerProbeWake"

export const WAKE_MESSAGE_ID = "msg_overseerprobe0000000000001"

export const WAKE_MESSAGE_TEXT =
  "Overseer probe synthetic: reply with one short sentence describing the step you are on."

export const WAKE_DESCRIPTION = "Overseer probe synthetic"

export const WAKE_ATTEMPT_LIMIT = 2

export const GENERATE_PROVIDER_ID = "omniroute"

export const GENERATE_MODEL_ID = "cc/claude-haiku-5-5"

export const GENERATE_PROMPT = "Reply with exactly: overseer-probe-ok"

export const MISSING_PROVIDER_ID = "omniroute"

export const MISSING_MODEL_ID = "overseer/not-installed"

export const CATALOG_PROVIDER_ID = "opencode"

export const CATALOG_MODEL_ID = "hy4-flash-free"

export const KIND_GENERATE_CATALOG = "probe.generate.catalog"

export const INSTRUCTION_CANARY = "OVERSEER-INSTRUCTION-CANARY-7f3a91"

export const INSTRUCTIONS_PROBE_ID = "overseer-probe-context"

export const RECORDED_EVENT_TYPES = [
  "session.created",
  "session.idle",
  "session.synthetic",
  "session.inbox.enqueued",
  "session.inbox.delivered",
  "session.inbox.cancelled",
  "session.inbox.delivery.changed",
  "session.execution.started",
  "session.execution.succeeded",
  "session.execution.failed",
  "session.execution.interrupted",
  "session.step.started",
  "session.step.ended",
  "session.step.failed",
  "session.text.ended",
  "session.tool.input.started",
  "session.tool.input.ended",
  "session.tool.called",
  "session.tool.progress",
  "session.tool.success",
  "session.tool.failed",
  "session.shell.started",
  "session.shell.ended",
  "session.compaction.started",
  "session.compaction.ended",
  "session.compaction.failed",
  "session.deleted",
  "session.moved",
  "session.instructions.updated",
  "session.model.selected",
  "session.status",
  "permission.asked",
  "permission.replied",
  "shell.created",
  "shell.exited",
  "shell.deleted",
  "location.shutdown",
]
