import { type DatabaseSync } from "node:sqlite"

export type MaybeCallID = string | null

export type MaybeFixtureWindow = string | null

export interface FixtureSession {
  id: string
  parentID: MaybeCallID
  createdAt: number
}

export interface FixtureMessage {
  id: string
  sessionID: string
  type: string
  seq: number
  createdAt: number
  data: string
}

export interface FixturePart {
  messageID: string
  sessionID: string
  ordinal: number
  type: string
  callID: MaybeCallID
  createdAt: number
  data: string
}

export interface ReplayDatabase {
  path: string
  database: DatabaseSync
}
