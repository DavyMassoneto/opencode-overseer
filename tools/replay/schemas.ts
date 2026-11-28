import { Schema } from "effect"

export const SESSION_ROW = Schema.Struct({
  id: Schema.String,
  parent_id: Schema.String,
  time_created: Schema.Number,
})

export const MESSAGE_ROW = Schema.Struct({
  id: Schema.String,
  session_id: Schema.String,
  type: Schema.String,
  seq: Schema.Number,
  time_created: Schema.Number,
  data: Schema.String,
})

export const PART_ROW = Schema.Struct({
  message_id: Schema.String,
  session_id: Schema.String,
  ordinal: Schema.Number,
  type: Schema.String,
  call_id: Schema.NullOr(Schema.String),
  time_created: Schema.Number,
  data: Schema.String,
})

export const USER_DATA = Schema.Struct({
  text: Schema.String,
})

export const TOKENS_DATA = Schema.Struct({
  input: Schema.Number,
  output: Schema.Number,
  cache: Schema.Struct({
    read: Schema.Number,
    write: Schema.Number,
  }),
})

export const ASSISTANT_DATA = Schema.Struct({
  tokens: Schema.optional(Schema.NullOr(TOKENS_DATA)),
  finish: Schema.optional(Schema.NullOr(Schema.String)),
  error: Schema.optional(
    Schema.Struct({
      message: Schema.optional(Schema.String),
    }),
  ),
})

export const COMPACTION_DATA = Schema.Struct({
  status: Schema.String,
})

export const TEXT_DATA = Schema.Struct({
  text: Schema.String,
})

export const TOOL_CONTENT_ITEM = Schema.Struct({
  text: Schema.optional(Schema.String),
})

export const TOOL_DATA = Schema.Struct({
  name: Schema.String,
  state: Schema.Struct({
    status: Schema.String,
    input: Schema.Json,
    content: Schema.optional(Schema.NullOr(Schema.Array(TOOL_CONTENT_ITEM))),
  }),
})

export const EPISODES_FILE = Schema.Struct({
  episodes: Schema.Array(
    Schema.Struct({
      label: Schema.String,
      child: Schema.String,
      evidence: Schema.NonEmptyArray(Schema.String),
    }),
  ),
})
