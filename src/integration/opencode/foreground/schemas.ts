import { Schema } from "effect"

export const SHELL_INPUT_PAYLOAD = Schema.Struct({
  background: Schema.optionalKey(Schema.Boolean),
})

export const FOREGROUND_SETTINGS = Schema.Struct({
  enabled: Schema.optionalKey(Schema.Boolean),
  thresholdSeconds: Schema.optionalKey(Schema.Int),
})
