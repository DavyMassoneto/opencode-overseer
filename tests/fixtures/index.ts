import { type FSWatcher, readdirSync, readFileSync, watch } from "node:fs"
import { join } from "node:path"
import { type OpenCodeClient, type OpenCodeEvent } from "@opencode/client"
import { Schema } from "effect"
import { createTestSession, PROBE_RECORD_SCHEMA, type ProbeRecordShape, promptSession } from "./opencode"

export * from "./foreground"
export * from "./foreground-gaps"
export * from "./isolation"
export * from "./opencode"
export * from "./replay"
export * from "./review"
export * from "./review-gaps"
export * from "./windows"

export interface SecondLocationInput {
  client: OpenCodeClient
  project: string
  agent: string
  probeDirectory: string
  timeoutMs: number
}

export async function probeSecondLocation(input: SecondLocationInput): Promise<ProbeRecordMatch> {
  const session = await createTestSession(input.client, {
    directory: input.project,
    title: "overseer phase0 second location",
    agent: input.agent,
  })
  await promptSession(input.client, session.id, "Reply with the single word OK. Do not call any tool.")
  await waitForProbeRecord(
    input.probeDirectory,
    (record) => record.kind === "hook.idle" && record.sessionID === session.id,
    input.timeoutMs,
  )
  return waitForProbeRecord(
    input.probeDirectory,
    (record) => record.kind === "setup" && record.location === input.project,
    input.timeoutMs,
  )
}

export type ProbeRecordMatch = ProbeRecordShape | null

export type RecordPredicate = (record: ProbeRecordShape) => boolean

export type MaybeWatcher = FSWatcher | null

export function settleWithin(promise: Promise<OpenCodeEvent>, timeoutMs: number): Promise<boolean> {
  return new Promise((resolved) => {
    const timer = setTimeout(() => resolved(false), timeoutMs)
    promise.then(
      () => {
        clearTimeout(timer)
        resolved(true)
      },
      () => {
        clearTimeout(timer)
        resolved(false)
      },
    )
  })
}

export function withDeadline<T>(promise: Promise<T>, label: string, timeoutMs: number): Promise<T> {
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

export function readProbeRecords(directory: string): ReadonlyArray<ProbeRecordShape> {
  const records: Array<ProbeRecordShape> = []
  for (const name of readdirSync(directory)) {
    if (!name.endsWith(".jsonl")) {
      continue
    }
    const lines = readFileSync(join(directory, name), "utf8").split("\n")
    for (const line of lines) {
      if (line.trim().length === 0) {
        continue
      }
      records.push(Schema.decodeUnknownSync(PROBE_RECORD_SCHEMA)(JSON.parse(line)))
    }
  }
  return records.sort((left, right) => left.at - right.at)
}

export function waitForProbeRecord(
  directory: string,
  predicate: RecordPredicate,
  timeoutMs: number,
): Promise<ProbeRecordMatch> {
  const initial = readProbeRecords(directory).find(predicate)
  if (initial) {
    return Promise.resolve(initial)
  }
  return new Promise((resolved) => {
    let watcher: MaybeWatcher = null
    const timer = setTimeout(() => {
      if (watcher) {
        watcher.close()
      }
      resolved(null)
    }, timeoutMs)
    watcher = watch(directory, () => {
      const found = readProbeRecords(directory).find(predicate)
      if (found) {
        clearTimeout(timer)
        if (watcher) {
          watcher.close()
        }
        resolved(found)
      }
    })
  })
}
