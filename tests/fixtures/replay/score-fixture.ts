import {
  closeReplayDatabase,
  insertMessage,
  insertPart,
  insertSession,
  SESSION_PARENT_A,
  writeReplayFixture,
} from "./sqlite-fixture"
import { type ReplayDatabase } from "./types"

export const SESSION_CHILD_C = "ses_fixture_child_c"
export const SCORE_STEP_COUNT = 25
export const SCORE_FIRST_STEP = 3010
export const SCORE_STEP_GAP = 10
export const SCORE_OUTPUT_TOKENS = 20

export function writeScoreFixture(directory: string): ReplayDatabase {
  const fixture = writeReplayFixture(directory)
  insertSession(fixture, { id: SESSION_CHILD_C, parentID: SESSION_PARENT_A, createdAt: 3000 })
  insertMessage(fixture, {
    id: "msg_fixture_c0",
    sessionID: SESSION_CHILD_C,
    type: "user",
    seq: 1,
    createdAt: 3000,
    data: JSON.stringify({ text: "delegation c" }),
  })
  for (let index = 0; index < SCORE_STEP_COUNT; index += 1) {
    insertStep(fixture, index)
  }
  insertMessage(fixture, {
    id: "msg_fixture_c99",
    sessionID: SESSION_CHILD_C,
    type: "idle",
    seq: SCORE_STEP_COUNT + 2,
    createdAt: 3300,
    data: JSON.stringify({ outcome: "succeeded" }),
  })
  closeReplayDatabase(fixture)
  return fixture
}

function insertStep(fixture: ReplayDatabase, index: number): void {
  const at = SCORE_FIRST_STEP + index * SCORE_STEP_GAP
  const id = `msg_fixture_c${index + 1}`
  const tokens = { input: 0, output: SCORE_OUTPUT_TOKENS, cache: { read: 0, write: 0 } }
  insertMessage(fixture, {
    id,
    sessionID: SESSION_CHILD_C,
    type: "assistant",
    seq: index + 2,
    createdAt: at,
    data: JSON.stringify({ tokens, finish: "stop" }),
  })
  insertPart(fixture, {
    messageID: id,
    sessionID: SESSION_CHILD_C,
    ordinal: 1,
    type: "text",
    callID: null,
    createdAt: at,
    data: JSON.stringify({ text: `step c${index}` }),
  })
}
