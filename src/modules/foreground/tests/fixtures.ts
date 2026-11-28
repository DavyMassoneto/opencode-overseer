import { type Observation, type ObservationKind } from "../internal"

export function childSession(at: number, childID: string, parentID: string): Observation {
  return { kind: "session-created", at, sessionID: childID, parentID }
}

export function shellCall(at: number, callID: string, codemode: boolean, background: boolean): Observation {
  return {
    kind: "tool-before",
    at,
    sessionID: "child-1",
    messageID: "message-1",
    callID,
    tool: "shell",
    codemode,
    background,
  }
}

export function shellCreated(at: number, shellID: string, startedAt: number): Observation {
  return { kind: "shell-created", at, shellID, startedAt }
}

export function shellProgress(at: number, callID: string, shellID: string): Observation {
  return { kind: "tool-progress", at, sessionID: "child-1", callID, shellID }
}

export function callEvent(kind: ObservationKind, at: number, callID: string): Observation {
  return { kind, at, sessionID: "child-1", callID }
}

export function sessionSignal(kind: ObservationKind, at: number, sessionID: string): Observation {
  return { kind, at, sessionID }
}

export function unload(at: number): Observation {
  return { kind: "unload", at }
}
