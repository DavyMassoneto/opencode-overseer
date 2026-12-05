import { tmpdir } from "node:os"
import { join } from "node:path"
import { type LinkType } from "./types"

export const DEFAULT_SCRATCH_FOLDER = "overseer-scratch"

export const SCRATCH_ROOT = process.env.OVERSEER_TEST_SCRATCH
  ? process.env.OVERSEER_TEST_SCRATCH
  : join(tmpdir(), DEFAULT_SCRATCH_FOLDER)

export const LOOPBACK_HOST = "127.0.0.1"

export const FORBIDDEN_PORT = 28894

export const RUN_FOLDER_PREFIX = "phase0-"

export const HOME_FOLDER = "home"
export const APPDATA_FOLDER = "AppData\\Roaming"
export const LOCALAPPDATA_FOLDER = "AppData\\Local"
export const CONFIG_FOLDER = "config"
export const DATA_FOLDER = "data"
export const CACHE_FOLDER = "cache"
export const STATE_FOLDER = "state"
export const TEMP_FOLDER = "tmp"
export const WORK_FOLDER = "work"
export const PROJECT_FOLDER = "project"
export const PROJECT_ALT_FOLDER = "project-alt"
export const FIXTURE_FOLDER = "fixture"
export const INSTALL_FOLDER = "install"
export const PROBE_FOLDER = "probe"
export const CONFIG_FILE_NAME = "opencode.jsonc"
export const DATABASE_FILE_NAME = "opencode.db"
export const OPENCODE_APPLICATION_FOLDER = "opencode"

export const HERITABLE_CONFIG_NAMES = ["opencode.json", "opencode.jsonc", ".opencode"]

export const PROGRAM_DATA_ENVIRONMENT = "ProgramData"

export const WINDOWS_PLATFORM = "win32"
export const DARWIN_PLATFORM = "darwin"
export const LINUX_PLATFORM = "linux"

export const DARWIN_SYSTEM_CONFIG_DIRECTORY = "/Library/Application Support/opencode"
export const LINUX_SYSTEM_CONFIG_DIRECTORY = "/etc/opencode"

export const DIRECTORY_LINK_TYPE: LinkType = process.platform === WINDOWS_PLATFORM ? "junction" : "dir"

export const INFERENCE_URL_ENVIRONMENT = "OVERSEER_TEST_INFERENCE_URL"
export const OMNIROUTE_URL = process.env.OVERSEER_TEST_INFERENCE_URL ? process.env.OVERSEER_TEST_INFERENCE_URL : ""
export const OMNIROUTE_KEY_ENVIRONMENT = "OMNIROUTE_API_KEY"
export const CREDENTIAL_INTEGRATION = "omniroute"
export const CREDENTIAL_DATABASE_PARTS = [".local", "share", "opencode", "opencode.db"]
export const CREDENTIAL_QUERY =
  "select value from credential where integration_id = ? and active = 1 order by time_created desc limit 1"

export const HOME_ENVIRONMENT = "HOME"
export const USERPROFILE_ENVIRONMENT = "USERPROFILE"
export const XDG_CONFIG_ENVIRONMENT = "XDG_CONFIG_HOME"
export const XDG_DATA_ENVIRONMENT = "XDG_DATA_HOME"
export const XDG_CACHE_ENVIRONMENT = "XDG_CACHE_HOME"
export const XDG_STATE_ENVIRONMENT = "XDG_STATE_HOME"
export const TMP_ENVIRONMENT = "TMP"
export const TEMP_ENVIRONMENT = "TEMP"
export const TMPDIR_ENVIRONMENT = "TMPDIR"
export const APPDATA_ENVIRONMENT = "APPDATA"
export const LOCALAPPDATA_ENVIRONMENT = "LOCALAPPDATA"
export const CONFIG_DIR_ENVIRONMENT = "OPENCODE_CONFIG_DIR"
export const DATABASE_ENVIRONMENT = "OPENCODE_DB"

export const INHERITED_ENVIRONMENT_NAMES = [
  "PATH",
  "SystemRoot",
  "WINDIR",
  "ComSpec",
  "PATHEXT",
  "NUMBER_OF_PROCESSORS",
  "PROCESSOR_ARCHITECTURE",
  "PROCESSOR_IDENTIFIER",
]

export const PREFLIGHT_TIMEOUT_MS = 45_000
