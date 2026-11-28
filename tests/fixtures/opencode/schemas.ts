import { Schema } from "effect"

export const PACK_RESULT = Schema.Array(
  Schema.Struct({
    filename: Schema.String,
  }),
)

export const PACK_ENTRY = Schema.Struct({
  filename: Schema.String,
  files: Schema.Array(
    Schema.Struct({
      path: Schema.String,
    }),
  ),
})

export const PACK_INSPECTION = Schema.Array(PACK_ENTRY)

export const PROBE_RECORD_SCHEMA = Schema.Struct({
  instance: Schema.String,
  location: Schema.String,
  at: Schema.Number,
  kind: Schema.String,
  sessionID: Schema.NullOr(Schema.String),
  messageID: Schema.NullOr(Schema.String),
  callID: Schema.NullOr(Schema.String),
  tool: Schema.NullOr(Schema.String),
  codemode: Schema.NullOr(Schema.Boolean),
  status: Schema.NullOr(Schema.String),
  shellID: Schema.NullOr(Schema.String),
  background: Schema.NullOr(Schema.Boolean),
  partStatus: Schema.NullOr(Schema.String),
  partFound: Schema.NullOr(Schema.Boolean),
  instructionText: Schema.NullOr(Schema.Boolean),
  instructionKey: Schema.NullOr(Schema.String),
  workspaceID: Schema.NullOr(Schema.String),
  text: Schema.NullOr(Schema.String),
  errorTag: Schema.NullOr(Schema.String),
  count: Schema.NullOr(Schema.Number),
})

export type ProbeRecordShape = typeof PROBE_RECORD_SCHEMA.Type
