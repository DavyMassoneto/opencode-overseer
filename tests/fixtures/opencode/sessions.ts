import {
  type OpenCodeClient,
  type OpenCodeEvent,
  type SessionInfo,
  type SessionMessageInfo,
  type SessionSyntheticInput,
  type SessionSyntheticOutput,
} from "@opencode/client"
import { type MaybeString } from "../isolation"
import { FIXTURE_MODEL, PARENT_AGENT_ID } from "./constants"
import { type EventStream, type ModelReference, type SessionSetup } from "./types"

export function splitModel(model: string): ModelReference {
  const slash = model.indexOf("/")
  if (slash <= 0 || slash === model.length - 1) {
    throw new Error(`The fixture model ${model} is not providerID/modelID.`)
  }
  return { providerID: model.slice(0, slash), id: model.slice(slash + 1) }
}

export function sessionIDOf(event: OpenCodeEvent): MaybeString {
  if ("sessionID" in event.data) {
    const value: MaybeString = event.data.sessionID
    if (typeof value === "string") {
      return value
    }
  }
  return null
}

export async function createTestSession(client: OpenCodeClient, setup: SessionSetup): Promise<SessionInfo> {
  const reference = splitModel(FIXTURE_MODEL)
  const agent = setup.agent.length > 0 ? setup.agent : PARENT_AGENT_ID
  const metadata = setup.metadata ? setup.metadata : null
  return client.session.create({
    agent,
    model: { providerID: reference.providerID, id: reference.id },
    location: { directory: setup.directory },
    title: setup.title,
    metadata,
  })
}

export async function promptSession(client: OpenCodeClient, sessionID: string, text: string): Promise<void> {
  await client.session.prompt({ sessionID, text })
}

export async function sendSynthetic(
  client: OpenCodeClient,
  input: SessionSyntheticInput,
): Promise<SessionSyntheticOutput> {
  return client.session.synthetic(input)
}

export async function listSessions(client: OpenCodeClient): Promise<ReadonlyArray<SessionInfo>> {
  const response = await client.session.list({ limit: 200, order: "asc" })
  return response.data
}

export async function readContext(
  client: OpenCodeClient,
  sessionID: string,
): Promise<ReadonlyArray<SessionMessageInfo>> {
  return client.session.context({ sessionID })
}

export async function readMessages(
  client: OpenCodeClient,
  sessionID: string,
): Promise<ReadonlyArray<SessionMessageInfo>> {
  const response = await client.message.list({ sessionID, order: "asc", limit: 200 })
  return response.data
}

export function waitForSessionEvent(
  stream: EventStream,
  type: string,
  sessionID: MaybeString,
  label: string,
): Promise<OpenCodeEvent> {
  return stream.waitFor(
    (event) => event.type === type && (typeof sessionID !== "string" || sessionIDOf(event) === sessionID),
    label,
  )
}

export function waitForIdle(stream: EventStream, sessionID: string): Promise<OpenCodeEvent> {
  return waitForSessionEvent(stream, "session.idle", sessionID, `session.idle of ${sessionID}`)
}
