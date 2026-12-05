import { type Observation } from "#overseer/modules"
import { type MaybeObservation, type PluginEvent } from "../types"
import {
  COMMAND_INPUT_KEY,
  LOCATION_SHUTDOWN_EVENT,
  RUNNING_METADATA_STATUS,
  SESSION_CREATED_EVENT,
  SESSION_DELETED_EVENT,
  SHELL_CREATED_EVENT,
  SHELL_EXITED_EVENT,
  SHELL_METADATA_KEY,
  STATUS_METADATA_KEY,
  TOOL_CALLED_EVENT,
  TOOL_FAILED_EVENT,
  TOOL_INPUT_STARTED_EVENT,
  TOOL_PROGRESS_EVENT,
  TOOL_SUCCESS_EVENT,
} from "./constants"

function observationOfToolStart(event: PluginEvent): MaybeObservation {
  if (event.type !== TOOL_INPUT_STARTED_EVENT) {
    return null
  }
  return {
    kind: "tool-before",
    at: Date.now(),
    sessionID: event.data.sessionID,
    messageID: event.data.assistantMessageID,
    callID: event.data.id,
    tool: event.data.name,
    codemode: false,
    background: false,
  }
}

function observationOfCalled(event: PluginEvent): MaybeObservation {
  if (event.type !== TOOL_CALLED_EVENT) {
    return null
  }
  const observation: Observation = {
    kind: "tool-called",
    at: Date.now(),
    sessionID: event.data.sessionID,
    callID: event.data.id,
  }
  const command = event.data.input[COMMAND_INPUT_KEY]
  if (typeof command === "string") {
    observation.command = command
  }
  return observation
}

function observationOfProgress(event: PluginEvent): MaybeObservation {
  if (event.type !== TOOL_PROGRESS_EVENT) {
    return null
  }
  const observation: Observation = {
    kind: "tool-progress",
    at: Date.now(),
    sessionID: event.data.sessionID,
    callID: event.data.id,
  }
  const shellID = event.data.metadata[SHELL_METADATA_KEY]
  if (typeof shellID === "string") {
    observation.shellID = shellID
  }
  return observation
}

function observationOfResult(event: PluginEvent): MaybeObservation {
  if (event.type === TOOL_FAILED_EVENT) {
    return { kind: "tool-failed", at: Date.now(), sessionID: event.data.sessionID, callID: event.data.id }
  }
  if (event.type !== TOOL_SUCCESS_EVENT) {
    return null
  }
  const metadata = event.data.metadata
  const status = metadata ? metadata[STATUS_METADATA_KEY] : null
  return {
    kind: "tool-success",
    at: Date.now(),
    sessionID: event.data.sessionID,
    callID: event.data.id,
    promotion: status === RUNNING_METADATA_STATUS,
  }
}

function observationOfShell(event: PluginEvent): MaybeObservation {
  if (event.type === SHELL_CREATED_EVENT) {
    return {
      kind: "shell-created",
      at: Date.now(),
      shellID: event.data.info.id,
      startedAt: event.data.info.time.started,
    }
  }
  if (event.type === SHELL_EXITED_EVENT) {
    return { kind: "shell-exited", at: Date.now(), shellID: event.data.id }
  }
  return null
}

function observationOfSession(event: PluginEvent, directory: string): MaybeObservation {
  if (event.type === SESSION_CREATED_EVENT) {
    const parentID = event.data.parentID
    if (typeof parentID === "string" && event.data.location.directory === directory) {
      return { kind: "session-created", at: Date.now(), sessionID: event.data.sessionID, parentID }
    }
    return null
  }
  if (event.type === SESSION_DELETED_EVENT) {
    return { kind: "session-deleted", at: Date.now(), sessionID: event.data.sessionID }
  }
  return null
}

function observationOfShutdown(event: PluginEvent, directory: string): MaybeObservation {
  if (event.type !== LOCATION_SHUTDOWN_EVENT) {
    return null
  }
  const location = event.location
  if (!location) {
    return null
  }
  if (location.directory !== directory) {
    return null
  }
  return { kind: "unload", at: Date.now() }
}

export function observationOfEvent(event: PluginEvent, directory: string): MaybeObservation {
  const candidates = [
    observationOfShutdown(event, directory),
    observationOfSession(event, directory),
    observationOfToolStart(event),
    observationOfCalled(event),
    observationOfProgress(event),
    observationOfResult(event),
    observationOfShell(event),
  ]
  for (const candidate of candidates) {
    if (candidate) {
      return candidate
    }
  }
  return null
}
