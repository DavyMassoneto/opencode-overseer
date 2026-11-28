import { homedir, tmpdir } from "node:os"
import { roots } from "@opencode/util/global-roots"

const APPDATA_ENVIRONMENT = "APPDATA"
const LOCALAPPDATA_ENVIRONMENT = "LOCALAPPDATA"
const CONFIG_DIR_ENVIRONMENT = "OPENCODE_CONFIG_DIR"
const DATABASE_ENVIRONMENT = "OPENCODE_DB"
const OPENCODE_APPLICATION_FOLDER = "opencode"

function required(name: string): string {
  const value = process.env[name]
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`The preflight environment is missing ${name}.`)
  }
  return value
}

const report = {
  homedir: homedir(),
  tmpdir: tmpdir(),
  cwd: process.cwd(),
  appData: required(APPDATA_ENVIRONMENT),
  localAppData: required(LOCALAPPDATA_ENVIRONMENT),
  configDir: required(CONFIG_DIR_ENVIRONMENT),
  databaseFile: required(DATABASE_ENVIRONMENT),
  roots: roots(OPENCODE_APPLICATION_FOLDER),
}

process.stdout.write(JSON.stringify(report))
