import { existsSync } from "node:fs"
import { DatabaseSync } from "node:sqlite"
import { Schema } from "effect"
import {
  CHILD_SESSION_QUERY,
  DATABASE_URI_PREFIX,
  DATABASE_URI_QUERY,
  EMPTY_TEXT,
  ERROR_DATABASE_MISSING,
  ERROR_SEPARATOR,
  MESSAGE_ASSISTANT,
  MESSAGE_COMPACTION,
  MESSAGE_QUERY,
  MESSAGE_USER,
  PART_QUERY,
  PART_TEXT,
  PART_TOOL,
  QUERY_ONLY_PRAGMA,
  TOOL_OUTPUT_JOIN,
} from "./constants"
import {
  ASSISTANT_DATA,
  COMPACTION_DATA,
  MESSAGE_ROW,
  PART_ROW,
  SESSION_ROW,
  TEXT_DATA,
  TOOL_DATA,
  USER_DATA,
} from "./schemas"
import {
  type ChildSessionRow,
  type MaybeString,
  type MaybeTokens,
  type Row,
  type StoredChild,
  type StoredMessage,
  type StoredPart,
} from "./types"

export function openDatabase(databasePath: string): DatabaseSync {
  if (!existsSync(databasePath)) {
    throw new Error(ERROR_DATABASE_MISSING + ERROR_SEPARATOR + databasePath)
  }
  const database = new DatabaseSync(DATABASE_URI_PREFIX + databasePath + DATABASE_URI_QUERY, { readOnly: true })
  database.exec(QUERY_ONLY_PRAGMA)
  return database
}

export function closeDatabase(database: DatabaseSync): void {
  database.close()
}

export function readChildSessions(database: DatabaseSync): ReadonlyArray<StoredChild> {
  const children: Array<StoredChild> = []
  for (const raw of database.prepare(CHILD_SESSION_QUERY).all()) {
    const child = childOf(raw)
    children.push(readChild(database, child))
  }
  return children
}

function childOf(raw: Row): ChildSessionRow {
  const row = Schema.decodeUnknownSync(SESSION_ROW)(raw)
  return { id: row.id, parentID: row.parent_id, createdAt: row.time_created }
}

function readChild(database: DatabaseSync, child: ChildSessionRow): StoredChild {
  const parts = readParts(database, child.id)
  const messages: Array<StoredMessage> = []
  for (const raw of database.prepare(MESSAGE_QUERY).all(child.id)) {
    messages.push(storedMessage(raw, parts))
  }
  return { child, messages }
}

function readParts(database: DatabaseSync, sessionID: string): ReadonlyMap<string, ReadonlyArray<StoredPart>> {
  const grouped = new Map<string, Array<StoredPart>>()
  for (const raw of database.prepare(PART_QUERY).all(sessionID)) {
    const row = Schema.decodeUnknownSync(PART_ROW)(raw)
    const part = storedPart(row)
    const existing = grouped.get(row.message_id)
    if (existing) {
      existing.push(part)
    } else {
      grouped.set(row.message_id, [part])
    }
  }
  return grouped
}

function storedMessage(raw: Row, parts: ReadonlyMap<string, ReadonlyArray<StoredPart>>): StoredMessage {
  const row = Schema.decodeUnknownSync(MESSAGE_ROW)(raw)
  const base: StoredMessage = {
    id: row.id,
    type: row.type,
    createdAt: row.time_created,
    text: EMPTY_TEXT,
    status: EMPTY_TEXT,
    finish: null,
    tokens: null,
    error: EMPTY_TEXT,
    parts: messageParts(parts, row.id),
  }
  if (row.type === MESSAGE_USER) {
    return { ...base, text: Schema.decodeUnknownSync(USER_DATA)(JSON.parse(row.data)).text }
  }
  if (row.type === MESSAGE_ASSISTANT) {
    const data = Schema.decodeUnknownSync(ASSISTANT_DATA)(JSON.parse(row.data))
    return { ...base, finish: finishOf(data.finish), tokens: tokensOf(data.tokens), error: errorOf(data.error) }
  }
  if (row.type === MESSAGE_COMPACTION) {
    return { ...base, status: Schema.decodeUnknownSync(COMPACTION_DATA)(JSON.parse(row.data)).status }
  }
  return base
}

function messageParts(
  parts: ReadonlyMap<string, ReadonlyArray<StoredPart>>,
  messageID: string,
): ReadonlyArray<StoredPart> {
  const found = parts.get(messageID)
  if (found) {
    return found
  }
  return []
}

function storedPart(row: (typeof PART_ROW)["Type"]): StoredPart {
  const part: StoredPart = {
    createdAt: row.time_created,
    type: row.type,
    callID: row.call_id,
    text: EMPTY_TEXT,
    tool: EMPTY_TEXT,
    status: EMPTY_TEXT,
    input: EMPTY_TEXT,
    output: EMPTY_TEXT,
  }
  if (row.type === PART_TEXT) {
    return { ...part, text: Schema.decodeUnknownSync(TEXT_DATA)(JSON.parse(row.data)).text }
  }
  if (row.type === PART_TOOL) {
    const data = Schema.decodeUnknownSync(TOOL_DATA)(JSON.parse(row.data))
    const fields: StoredPart = {
      ...part,
      tool: data.name,
      status: data.state.status,
      input: JSON.stringify(data.state.input),
      output: toolOutput(data.state.content),
    }
    return fields
  }
  return part
}

function toolOutput(content: (typeof TOOL_DATA)["Type"]["state"]["content"]): string {
  if (!Array.isArray(content)) {
    return EMPTY_TEXT
  }
  const texts: Array<string> = []
  for (const item of content) {
    if (typeof item.text === "string") {
      texts.push(item.text)
    }
  }
  return texts.join(TOOL_OUTPUT_JOIN)
}

function finishOf(finish: (typeof ASSISTANT_DATA)["Type"]["finish"]): MaybeString {
  if (typeof finish === "string") {
    return finish
  }
  return null
}

function tokensOf(tokens: (typeof ASSISTANT_DATA)["Type"]["tokens"]): MaybeTokens {
  if (tokens) {
    return { input: tokens.input, output: tokens.output, cacheRead: tokens.cache.read, cacheWrite: tokens.cache.write }
  }
  return null
}

function errorOf(error: (typeof ASSISTANT_DATA)["Type"]["error"]): string {
  if (error && typeof error.message === "string") {
    return error.message
  }
  return EMPTY_TEXT
}
