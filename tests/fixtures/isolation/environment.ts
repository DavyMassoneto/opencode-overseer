import {
  APPDATA_ENVIRONMENT,
  CONFIG_DIR_ENVIRONMENT,
  DATABASE_ENVIRONMENT,
  HOME_ENVIRONMENT,
  INHERITED_ENVIRONMENT_NAMES,
  LOCALAPPDATA_ENVIRONMENT,
  OMNIROUTE_KEY_ENVIRONMENT,
  TEMP_ENVIRONMENT,
  TMP_ENVIRONMENT,
  TMPDIR_ENVIRONMENT,
  USERPROFILE_ENVIRONMENT,
  XDG_CACHE_ENVIRONMENT,
  XDG_CONFIG_ENVIRONMENT,
  XDG_DATA_ENVIRONMENT,
  XDG_STATE_ENVIRONMENT,
} from "./constants"
import { isInside } from "./manifest"
import { type EnvironmentEntry, type PreflightDecision, type ScratchLayout } from "./types"

export function buildPathEnvironment(layout: ScratchLayout): ReadonlyArray<EnvironmentEntry> {
  return [
    { name: HOME_ENVIRONMENT, value: layout.home },
    { name: USERPROFILE_ENVIRONMENT, value: layout.home },
    { name: APPDATA_ENVIRONMENT, value: layout.appData },
    { name: LOCALAPPDATA_ENVIRONMENT, value: layout.localAppData },
    { name: XDG_CONFIG_ENVIRONMENT, value: layout.configBase },
    { name: XDG_DATA_ENVIRONMENT, value: layout.dataBase },
    { name: XDG_CACHE_ENVIRONMENT, value: layout.cacheBase },
    { name: XDG_STATE_ENVIRONMENT, value: layout.stateBase },
    { name: TMP_ENVIRONMENT, value: layout.tempBase },
    { name: TEMP_ENVIRONMENT, value: layout.tempBase },
    { name: TMPDIR_ENVIRONMENT, value: layout.tempBase },
    { name: CONFIG_DIR_ENVIRONMENT, value: layout.configDir },
    { name: DATABASE_ENVIRONMENT, value: layout.databaseFile },
  ]
}

export function buildInheritedEnvironment(): ReadonlyArray<EnvironmentEntry> {
  const entries: Array<EnvironmentEntry> = []
  for (const name of INHERITED_ENVIRONMENT_NAMES) {
    const value = process.env[name]
    if (typeof value === "string") {
      entries.push({ name, value })
    }
  }
  return entries
}

export function buildPlannedEnvironment(layout: ScratchLayout, apiKey: string): ReadonlyArray<EnvironmentEntry> {
  return [
    ...buildPathEnvironment(layout),
    ...buildInheritedEnvironment(),
    { name: OMNIROUTE_KEY_ENVIRONMENT, value: apiKey },
  ]
}

export function buildPreflightEnvironment(layout: ScratchLayout): ReadonlyArray<EnvironmentEntry> {
  return [...buildPathEnvironment(layout), ...buildInheritedEnvironment()]
}

export function environmentObject(entries: ReadonlyArray<EnvironmentEntry>): NodeJS.ProcessEnv {
  const environment: NodeJS.ProcessEnv = {}
  for (const entry of entries) {
    environment[entry.name] = entry.value
  }
  return environment
}

export function checkPathEnvironment(layout: ScratchLayout): PreflightDecision {
  const reasons: Array<string> = []
  for (const entry of buildPathEnvironment(layout)) {
    if (!isInside(layout.root, entry.value)) {
      reasons.push(`The environment variable ${entry.name} points to ${entry.value}, outside the run root.`)
    }
  }
  return { approved: reasons.length === 0, reasons }
}
