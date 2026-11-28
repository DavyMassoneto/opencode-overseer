import { Schema } from "effect"

export const JUDGE_FIELDS = Schema.Struct({
  status: Schema.optionalKey(Schema.String),
  code: Schema.optionalKey(Schema.String),
  evidence: Schema.optionalKey(Schema.Array(Schema.String)),
  reason: Schema.optionalKey(Schema.String),
})

export const JUDGE_FIELDS_TEXT = Schema.fromJsonString(JUDGE_FIELDS)

export const JUDGE_OBJECT_TEXT = Schema.fromJsonString(Schema.Struct({}))
