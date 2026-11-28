import { Schema } from "effect"
import { FOREGROUND_SETTINGS } from "../foreground"

export const PLUGIN_OPTIONS = Schema.Struct({
  foreground: Schema.optionalKey(FOREGROUND_SETTINGS),
  review: Schema.optionalKey(Schema.Json),
})

export const REVIEW_ROOT = Schema.Struct({
  foreground: Schema.optionalKey(Schema.Json),
  review: Schema.optionalKey(Schema.Json),
})

export const REVIEW_BLOCK = Schema.JsonObject
