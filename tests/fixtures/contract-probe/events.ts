import { type OpenCodeEvent } from "@opencode/client"
import { KIND_EVENT_PREFIX, RECORDED_EVENT_TYPES } from "./constants"
import { emitRecord, ignoreFailure, probeContext } from "./probes"
import { emptyFields, type MaybeText, type ProbeFields, type ProbeRuntime } from "./types"

export function watchEvents(runtime: ProbeRuntime, signal: AbortSignal): void {
  consumeEvents(runtime, signal).catch(ignoreFailure)
}

function readSession(fields: ProbeFields, event: OpenCodeEvent): void {
  if ("sessionID" in event.data) {
    const sessionID: MaybeText = event.data.sessionID
    if (typeof sessionID === "string") {
      fields.sessionID = sessionID
    }
  }
}

function fillToolEvent(event: OpenCodeEvent, fields: ProbeFields): void {
  switch (event.type) {
    case "session.tool.called":
      fields.callID = event.data.id
      break
    case "session.tool.progress": {
      fields.callID = event.data.id
      const shellID = event.data.metadata.shellID
      if (typeof shellID === "string") {
        fields.shellID = shellID
      }
      break
    }
    case "session.tool.success":
      fields.callID = event.data.id
      fields.status = "success"
      break
    case "session.tool.failed":
      fields.callID = event.data.id
      fields.status = "failed"
      break
    case "shell.created":
      fields.shellID = event.data.info.id
      fields.status = event.data.info.status
      fields.count = event.data.info.time.started
      fields.text = event.data.info.shell
      break
    case "shell.exited":
      fields.shellID = event.data.id
      fields.status = event.data.status
      break
    case "session.step.ended":
      fields.messageID = event.data.assistantMessageID
      fields.status = event.data.finish
      fields.count = event.data.tokens.output
      break
    case "session.step.failed":
      fields.messageID = event.data.assistantMessageID
      fields.status = "failed"
      break
    case "session.text.ended":
      fields.messageID = event.data.assistantMessageID
      fields.count = event.data.text.length
      break
    case "session.compaction.ended":
      fields.status = event.data.reason
      break
    default:
      break
  }
}

function fillSessionEvent(event: OpenCodeEvent, fields: ProbeFields): void {
  switch (event.type) {
    case "session.inbox.enqueued":
      fields.messageID = event.data.inboxID
      fields.status = event.data.item.type
      break
    case "session.inbox.delivered":
    case "session.inbox.cancelled":
      fields.messageID = event.data.inboxID
      break
    case "session.inbox.delivery.changed":
      fields.messageID = event.data.inboxID
      fields.status = event.data.delivery
      break
    case "session.synthetic":
      fields.text = event.data.description ? event.data.description : event.data.text.slice(0, 120)
      break
    case "permission.asked":
      fields.text = event.data.action
      fields.status = event.data.resources.join(" ").slice(0, 200)
      break
    case "session.moved":
      fields.status = event.data.location.directory
      break
    default:
      break
  }
}

async function consumeEvents(runtime: ProbeRuntime, signal: AbortSignal): Promise<void> {
  for await (const event of runtime.host.event.subscribe({ signal })) {
    if (!RECORDED_EVENT_TYPES.includes(event.type)) {
      continue
    }
    const fields = emptyFields()
    fields.kind = `${KIND_EVENT_PREFIX}${event.type}`
    readSession(fields, event)
    fillToolEvent(event, fields)
    fillSessionEvent(event, fields)
    emitRecord(runtime, fields)
    if (event.type === "session.tool.progress" && typeof fields.sessionID === "string") {
      await probeContext(runtime, fields.sessionID, event.data.id)
    }
  }
}
