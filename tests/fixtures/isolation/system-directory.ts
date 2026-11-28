import { join } from "node:path"
import {
  DARWIN_PLATFORM,
  DARWIN_SYSTEM_CONFIG_DIRECTORY,
  LINUX_SYSTEM_CONFIG_DIRECTORY,
  OPENCODE_APPLICATION_FOLDER,
  PROGRAM_DATA_ENVIRONMENT,
  WINDOWS_PLATFORM,
} from "./constants"
import { type MaybeString } from "./types"

export function systemConfigDirectory(platform: string, environment: NodeJS.ProcessEnv): MaybeString {
  if (platform === WINDOWS_PLATFORM) {
    return programDataDirectory(environment)
  }
  if (platform === DARWIN_PLATFORM) {
    return DARWIN_SYSTEM_CONFIG_DIRECTORY
  }
  return LINUX_SYSTEM_CONFIG_DIRECTORY
}

function programDataDirectory(environment: NodeJS.ProcessEnv): MaybeString {
  const programData = environment[PROGRAM_DATA_ENVIRONMENT]
  if (typeof programData !== "string") {
    return null
  }
  return join(programData, OPENCODE_APPLICATION_FOLDER)
}
