import { appendFileSync } from "node:fs"
import { join } from "node:path"
import {
  CATALOG_MODEL_ID,
  CATALOG_PROVIDER_ID,
  GENERATE_MODEL_ID,
  GENERATE_PROMPT,
  GENERATE_PROVIDER_ID,
  KIND_CONTEXT_PROBE,
  KIND_GENERATE,
  KIND_GENERATE_CATALOG,
  KIND_GENERATE_FAILURE,
  KIND_MODELS,
  KIND_SYNTHETIC,
  MISSING_MODEL_ID,
  MISSING_PROVIDER_ID,
  WAKE_ATTEMPT_LIMIT,
  WAKE_DESCRIPTION,
  WAKE_MESSAGE_ID,
  WAKE_MESSAGE_TEXT,
  WAKE_METADATA_KEY,
} from "./constants"
import { type AssistantContent, emptyFields, type ProbeFields, type ProbeRecord, type ProbeRuntime } from "./types"

const wakeAttempts = new Map<string, number>()

export function ignoreFailure(): void {}

export function emitRecord(runtime: ProbeRuntime, fields: ProbeFields): void {
  const record: ProbeRecord = {
    ...fields,
    instance: runtime.instance,
    location: runtime.location,
    at: Date.now(),
  }
  appendFileSync(join(runtime.directory, `${runtime.instance}.jsonl`), `${JSON.stringify(record)}\n`)
}

function readToolPart(
  fields: ProbeFields,
  messageID: string,
  content: ReadonlyArray<AssistantContent>,
  callID: string,
): void {
  for (const part of content) {
    if (part.type !== "tool" || part.id !== callID) {
      continue
    }
    fields.partFound = true
    fields.partStatus = part.state.status
    fields.messageID = messageID
    if ("metadata" in part.state) {
      const shellID = part.state.metadata.shellID
      if (typeof shellID === "string") {
        fields.shellID = shellID
      }
    }
  }
}

function fillError(fields: ProbeFields, error: Error): void {
  fields.errorTag = error.name
  fields.text = error.message.slice(0, 400)
}

export async function probeContext(runtime: ProbeRuntime, sessionID: string, callID: string): Promise<void> {
  const fields = emptyFields()
  fields.kind = KIND_CONTEXT_PROBE
  fields.sessionID = sessionID
  fields.callID = callID
  try {
    const parts = await runtime.host.session.context({ sessionID })
    for (const message of parts) {
      if (message.type !== "assistant") {
        continue
      }
      readToolPart(fields, message.id, message.content, callID)
    }
  } catch (error) {
    fillError(fields, error instanceof Error ? error : new Error(String(error)))
  }
  emitRecord(runtime, fields)
}

export async function probeWake(runtime: ProbeRuntime, sessionID: string): Promise<void> {
  const info = await runtime.host.session.get({ sessionID })
  const marker = info.metadata ? info.metadata[WAKE_METADATA_KEY] : null
  if (marker === "true") {
    const attempts = wakeAttempts.get(sessionID)
    const count = typeof attempts === "number" ? attempts : 0
    if (count < WAKE_ATTEMPT_LIMIT) {
      await sendWake(runtime, sessionID, count)
    }
  }
}

async function sendWake(runtime: ProbeRuntime, sessionID: string, count: number): Promise<void> {
  const fields = emptyFields()
  fields.kind = KIND_SYNTHETIC
  fields.sessionID = sessionID
  fields.count = count + 1
  try {
    const sent = await runtime.host.session.synthetic({
      sessionID,
      id: WAKE_MESSAGE_ID,
      text: WAKE_MESSAGE_TEXT,
      description: WAKE_DESCRIPTION,
      delivery: "steer",
      resume: true,
    })
    fields.messageID = sent.id
  } catch (error) {
    fillError(fields, error instanceof Error ? error : new Error(String(error)))
  }
  wakeAttempts.set(sessionID, count + 1)
  emitRecord(runtime, fields)
}

export async function runGenerationProbe(runtime: ProbeRuntime): Promise<void> {
  const controller = new AbortController()
  const fields = emptyFields()
  fields.kind = KIND_GENERATE
  try {
    const result = await runtime.host.experimental.generate.text(
      { model: { providerID: GENERATE_PROVIDER_ID, id: GENERATE_MODEL_ID }, prompt: GENERATE_PROMPT },
      { signal: controller.signal },
    )
    fields.text = result.text.slice(0, 200)
    fields.count = result.text.length
  } catch (error) {
    fillError(fields, error instanceof Error ? error : new Error(String(error)))
  }
  emitRecord(runtime, fields)
  await runMissingModelProbe(runtime)
}

async function runMissingModelProbe(runtime: ProbeRuntime): Promise<void> {
  const controller = new AbortController()
  const fields = emptyFields()
  fields.kind = KIND_GENERATE_FAILURE
  try {
    const result = await runtime.host.experimental.generate.text(
      { model: { providerID: MISSING_PROVIDER_ID, id: MISSING_MODEL_ID }, prompt: GENERATE_PROMPT },
      { signal: controller.signal },
    )
    fields.text = result.text.slice(0, 200)
    fields.errorTag = "no-error"
  } catch (error) {
    fillError(fields, error instanceof Error ? error : new Error(String(error)))
    if (error instanceof Error && "reason" in error) {
      fields.status = String(error.reason)
    }
  }
  emitRecord(runtime, fields)
}

export async function runCatalogGenerateProbe(runtime: ProbeRuntime): Promise<void> {
  const controller = new AbortController()
  const fields = emptyFields()
  fields.kind = KIND_GENERATE_CATALOG
  try {
    const result = await runtime.host.experimental.generate.text(
      { model: { providerID: CATALOG_PROVIDER_ID, id: CATALOG_MODEL_ID }, prompt: GENERATE_PROMPT },
      { signal: controller.signal },
    )
    fields.text = result.text.slice(0, 200)
    fields.count = result.text.length
  } catch (error) {
    fillError(fields, error instanceof Error ? error : new Error(String(error)))
  }
  emitRecord(runtime, fields)
}

export async function runModelProbe(runtime: ProbeRuntime): Promise<void> {
  const fields = emptyFields()
  fields.kind = KIND_MODELS
  try {
    const listing = await runtime.host.model.list()
    fields.count = listing.data.length
    fields.text = listing.data
      .slice(0, 8)
      .map((model) => model.id)
      .join(",")
  } catch (error) {
    fillError(fields, error instanceof Error ? error : new Error(String(error)))
  }
  emitRecord(runtime, fields)
}
