import { Schema } from "effect"
import { FOREGROUND_SETTINGS } from "../foreground"

export const PLUGIN_OPTIONS = Schema.Struct({
  foreground: Schema.optionalKey(FOREGROUND_SETTINGS),
})
