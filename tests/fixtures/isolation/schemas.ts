import { Schema } from "effect"

export const PREFLIGHT_ROOTS = Schema.Struct({
  data: Schema.String,
  cache: Schema.String,
  config: Schema.String,
  state: Schema.String,
  tmp: Schema.String,
})

export const PREFLIGHT_REPORT = Schema.Struct({
  homedir: Schema.String,
  tmpdir: Schema.String,
  cwd: Schema.String,
  appData: Schema.String,
  localAppData: Schema.String,
  configDir: Schema.String,
  databaseFile: Schema.String,
  roots: PREFLIGHT_ROOTS,
})

export const STORED_CREDENTIAL = Schema.Struct({
  key: Schema.String,
})

export const CREDENTIAL_ROW = Schema.Struct({
  value: Schema.String,
})
