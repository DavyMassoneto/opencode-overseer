import { mkdirSync } from "node:fs"
import { join } from "node:path"
import { DatabaseSync } from "node:sqlite"
import { type WorkThresholds } from "#overseer/modules/review/public"
import {
  type FixtureMessage,
  type FixturePart,
  type FixtureSession,
  type MaybeCallID,
  type ReplayDatabase,
} from "./types"

export const SESSION_PARENT_A = "ses_fixture_parent_a"
export const SESSION_PARENT_B = "ses_fixture_parent_b"
export const SESSION_CHILD_A = "ses_fixture_child_a"
export const SESSION_CHILD_B = "ses_fixture_child_b"

export const MESSAGE_DELEGATION_A = "msg_fixture_a1"
export const MESSAGE_STEP_A = "msg_fixture_a2"
export const MESSAGE_COMPACTION_A = "msg_fixture_a3"
export const MESSAGE_SYNTHETIC_A = "msg_fixture_a4"
export const MESSAGE_CORRECTION_A = "msg_fixture_a5"
export const MESSAGE_STEP_A2 = "msg_fixture_a6"
export const MESSAGE_IDLE_A = "msg_fixture_a7"
export const MESSAGE_LATE_A = "msg_fixture_a8"
export const MESSAGE_DELEGATION_B = "msg_fixture_b1"
export const MESSAGE_STEP_B = "msg_fixture_b2"
export const MESSAGE_IDLE_B = "msg_fixture_b3"

export const CALL_A = "call_fixture_a1"
export const CALL_B = "call_fixture_b1"

export const FIXTURE_CUTOFF = 5000
export const FIXTURE_THRESHOLDS: WorkThresholds = { workTokens: 10, toolCalls: 2 }
export const FIXTURE_DATABASE_NAME = "fixture.db"

const SCHEMA = [
  "create table session_v2 (id text primary key, parent_id text, time_created integer not null)",
  "create table session_message (id text primary key, session_id text not null, type text not null, seq integer not null, time_created integer not null, data text not null)",
  "create table session_part (message_id text not null, session_id text not null, ordinal integer not null, type text not null, call_id text, time_created integer not null, data text not null, primary key (message_id, ordinal))",
].join("; ")

const INSERT_SESSION = "insert into session_v2 (id, parent_id, time_created) values (?, ?, ?)"
const INSERT_MESSAGE =
  "insert into session_message (id, session_id, type, seq, time_created, data) values (?, ?, ?, ?, ?, ?)"
const INSERT_PART =
  "insert into session_part (message_id, session_id, ordinal, type, call_id, time_created, data) values (?, ?, ?, ?, ?, ?, ?)"

export function createReplayDatabase(directory: string, fileName: string): ReplayDatabase {
  mkdirSync(directory, { recursive: true })
  const path = join(directory, fileName)
  const database = new DatabaseSync(path)
  database.exec(SCHEMA)
  return { path, database }
}

export function insertSession(fixture: ReplayDatabase, session: FixtureSession): void {
  fixture.database.prepare(INSERT_SESSION).run(session.id, session.parentID, session.createdAt)
}

export function insertMessage(fixture: ReplayDatabase, message: FixtureMessage): void {
  const row = [message.id, message.sessionID, message.type, message.seq, message.createdAt, message.data]
  fixture.database.prepare(INSERT_MESSAGE).run(...row)
}

export function insertPart(fixture: ReplayDatabase, part: FixturePart): void {
  const row = [part.messageID, part.sessionID, part.ordinal, part.type, part.callID, part.createdAt, part.data]
  fixture.database.prepare(INSERT_PART).run(...row)
}

export function closeReplayDatabase(fixture: ReplayDatabase): void {
  fixture.database.close()
}

export function writeReplayFixture(directory: string): ReplayDatabase {
  const fixture = createReplayDatabase(directory, FIXTURE_DATABASE_NAME)
  insertSession(fixture, { id: SESSION_CHILD_A, parentID: SESSION_PARENT_A, createdAt: 900 })
  insertSession(fixture, { id: SESSION_CHILD_B, parentID: SESSION_PARENT_B, createdAt: 1900 })
  insertSession(fixture, { id: SESSION_PARENT_A, parentID: null, createdAt: 800 })
  insertSession(fixture, { id: SESSION_PARENT_B, parentID: null, createdAt: 1800 })
  insertMessage(fixture, userMessage(MESSAGE_DELEGATION_A, SESSION_CHILD_A, 1, 1000, "delegation a"))
  insertMessage(fixture, stepMessage(MESSAGE_STEP_A, SESSION_CHILD_A, 2, 1100, "stop", 20))
  insertMessage(
    fixture,
    messageOf(MESSAGE_COMPACTION_A, SESSION_CHILD_A, "compaction", 3, 1150, JSON.stringify({ status: "completed" })),
  )
  insertMessage(
    fixture,
    messageOf(MESSAGE_SYNTHETIC_A, SESSION_CHILD_A, "synthetic", 4, 1200, JSON.stringify({ text: "synthetic wake" })),
  )
  insertMessage(fixture, userMessage(MESSAGE_CORRECTION_A, SESSION_CHILD_A, 5, 1300, "correction a"))
  insertMessage(fixture, stepMessage(MESSAGE_STEP_A2, SESSION_CHILD_A, 6, 1400, "stop", 20))
  insertMessage(
    fixture,
    messageOf(MESSAGE_IDLE_A, SESSION_CHILD_A, "idle", 7, 1500, JSON.stringify({ outcome: "succeeded" })),
  )
  insertMessage(fixture, stepMessage(MESSAGE_LATE_A, SESSION_CHILD_A, 8, 9999, "stop", 20))
  insertMessage(fixture, userMessage(MESSAGE_DELEGATION_B, SESSION_CHILD_B, 1, 2000, "delegation b"))
  insertMessage(fixture, stepMessage(MESSAGE_STEP_B, SESSION_CHILD_B, 2, 2100, "tool-calls", 20))
  insertMessage(
    fixture,
    messageOf(MESSAGE_IDLE_B, SESSION_CHILD_B, "idle", 3, 2200, JSON.stringify({ outcome: "succeeded" })),
  )
  insertPart(fixture, textPart(MESSAGE_STEP_A, SESSION_CHILD_A, 1, 1100, "step a"))
  insertPart(fixture, toolPart(MESSAGE_STEP_A, SESSION_CHILD_A, 2, 1100, CALL_A, "shell"))
  insertPart(fixture, textPart(MESSAGE_STEP_A2, SESSION_CHILD_A, 1, 1400, "second step a"))
  insertPart(fixture, toolPart(MESSAGE_STEP_B, SESSION_CHILD_B, 1, 2100, CALL_B, "read"))
  return fixture
}

function userMessage(id: string, sessionID: string, seq: number, at: number, text: string): FixtureMessage {
  return messageOf(id, sessionID, "user", seq, at, JSON.stringify({ text }))
}

function stepMessage(
  id: string,
  sessionID: string,
  seq: number,
  at: number,
  finish: string,
  output: number,
): FixtureMessage {
  const data = { tokens: { input: 0, output, cache: { read: 0, write: 0 } }, finish }
  return messageOf(id, sessionID, "assistant", seq, at, JSON.stringify(data))
}

function messageOf(id: string, sessionID: string, type: string, seq: number, at: number, data: string): FixtureMessage {
  return { id, sessionID, type, seq, createdAt: at, data }
}

function textPart(messageID: string, sessionID: string, ordinal: number, at: number, text: string): FixturePart {
  return partOf(messageID, sessionID, ordinal, at, "text", null, JSON.stringify({ text }))
}

function toolPart(
  messageID: string,
  sessionID: string,
  ordinal: number,
  at: number,
  callID: string,
  tool: string,
): FixturePart {
  const state = { status: "completed", input: { command: "fixture" }, content: [{ type: "text", text: "ok" }] }
  return partOf(messageID, sessionID, ordinal, at, "tool", callID, JSON.stringify({ name: tool, state }))
}

function partOf(
  messageID: string,
  sessionID: string,
  ordinal: number,
  at: number,
  type: string,
  callID: MaybeCallID,
  data: string,
): FixturePart {
  return { messageID, sessionID, ordinal, type, callID, createdAt: at, data }
}
