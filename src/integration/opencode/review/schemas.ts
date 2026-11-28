import { Schema } from "effect"

export const NOTICE_METADATA = Schema.Struct({
  kind: Schema.optionalKey(Schema.String),
  childID: Schema.optionalKey(Schema.String),
  messageID: Schema.optionalKey(Schema.String),
  callID: Schema.optionalKey(Schema.String),
})

export const ENQUEUED_ITEM = Schema.Struct({
  type: Schema.String,
  payload: Schema.Struct({
    text: Schema.String,
    metadata: Schema.optionalKey(NOTICE_METADATA),
  }),
})

export const AUTOMATION_METADATA = Schema.Struct({
  automationID: Schema.optionalKey(Schema.String),
})

export const INSTRUCTION_ENTRY = Schema.Struct({
  key: Schema.String,
  text: Schema.String,
})

export const INSTRUCTION_METADATA = Schema.Struct({
  experimental: Schema.Struct({
    instructions: Schema.Array(INSTRUCTION_ENTRY),
  }),
})

export const HOST_ERROR = Schema.Struct({
  _tag: Schema.optionalKey(Schema.String),
  reason: Schema.optionalKey(Schema.String),
})
