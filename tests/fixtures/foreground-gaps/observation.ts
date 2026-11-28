import { type OpenCodeEvent } from "@opencode/client"
import { type Scenario } from "../foreground"
import { type EventPredicate, type EventStream } from "../opencode"
import { ARRIVAL_WAIT_MS } from "./constants"
import { type RecordedEntry } from "./types"

export function withinDeadline<T>(promise: Promise<T>, label: string, timeoutMs: number): Promise<T> {
  return new Promise((resolved, rejected) => {
    const timer = setTimeout(() => rejected(new Error(`${label} did not happen in ${timeoutMs} ms.`)), timeoutMs)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolved(value)
      },
      (error: Error) => {
        clearTimeout(timer)
        rejected(error)
      },
    )
  })
}

export function waitForArrival(scenario: Scenario, index: number): Promise<void> {
  const pipe = scenario.pipes[index]
  if (!pipe) {
    return Promise.reject(new Error(`no pipe ${index}`))
  }
  return withinDeadline(pipe.arrived, `fixture ${index} blocking`, ARRIVAL_WAIT_MS)
}

export function fixtureCommand(scenario: Scenario, index: number): string {
  const fixture = scenario.fixtures[index]
  if (!fixture) {
    throw new Error(`no fixture ${index}`)
  }
  return fixture.command
}

export function releasePipe(scenario: Scenario, index: number): void {
  const pipe = scenario.pipes[index]
  if (pipe) {
    pipe.release()
  }
}

export async function waitForChild(stream: EventStream, parentID: string): Promise<string> {
  const event = await stream.waitFor(
    (candidate) => candidate.type === "session.created" && candidate.data.parentID === parentID,
    `child of ${parentID}`,
  )
  if (event.type !== "session.created") {
    throw new Error("The awaited event is not a session creation.")
  }
  const childID: string = event.data.sessionID
  return childID
}

export async function waitForShellStart(stream: EventStream, sessionID: string): Promise<number> {
  const progress = await stream.waitFor(
    (event) =>
      event.type === "session.tool.progress" &&
      event.data.sessionID === sessionID &&
      typeof event.data.metadata.shellID === "string",
    `shell progress of ${sessionID}`,
  )
  if (progress.type !== "session.tool.progress") {
    throw new Error("The awaited event is not a tool progress.")
  }
  const shellID = progress.data.metadata.shellID
  const created = await stream.waitFor(
    (event) => event.type === "shell.created" && event.data.info.id === shellID,
    `shell created for ${sessionID}`,
  )
  if (created.type !== "shell.created") {
    throw new Error("The awaited event is not a shell creation.")
  }
  return created.data.info.time.started
}

export function entriesWhere(stream: EventStream, predicate: EventPredicate): ReadonlyArray<RecordedEntry> {
  const found: Array<RecordedEntry> = []
  stream.events.forEach((entry, index) => {
    if (predicate(entry.event)) {
      found.push({ index, at: entry.at, event: entry.event })
    }
  })
  return found
}

export function firstEntryWhere(stream: EventStream, predicate: EventPredicate, label: string): RecordedEntry {
  const [first] = entriesWhere(stream, predicate)
  if (!first) {
    throw new Error(`No event for ${label} was observed.`)
  }
  return first
}

export function isPromotion(event: OpenCodeEvent, sessionID: string): boolean {
  if (event.type !== "session.tool.success" || event.data.sessionID !== sessionID) {
    return false
  }
  const metadata = event.data.metadata
  return metadata ? metadata.status === "running" : false
}
