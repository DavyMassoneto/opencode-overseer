export const OPENCODE_CLI_PACKAGE_NAME = "@opencode/cli"

export const OPENCODE_BINARY_FOLDER = "bin"

export const OPENCODE_BINARY_FILE = "opencode.exe"

export const NPM_CLI_RELATIVE_PARTS = [
  ["node_modules", "npm", "bin", "npm-cli.js"],
  ["..", "lib", "node_modules", "npm", "bin", "npm-cli.js"],
]

export const OPENCODE_VERSION = "2.4.2"

export const OVERSEER_PACKAGE_NAME = "@davy121/opencode-overseer"

export const PROBE_PACKAGE_NAME = "@davy121/opencode-overseer-contract-probe"

export const SERVE_COMMAND = "serve"

export const HOSTNAME_FLAG = "--hostname"

export const PORT_FLAG = "--port"

export const LISTEN_HOST = "127.0.0.1"

export const PROVIDER_ID = "omniroute"

export const FIXTURE_MODEL = "omniroute/cc/claude-haiku-5-5"

export const PARENT_AGENT_ID = "overseer-test-parent"

export const CHILD_AGENT_ID = "overseer-test-child"

export const OPENCODE_APP_FOLDER = "opencode"

export const LISTENING_PATTERN = /server listening on (\S+)/

export const PASSWORD_PATTERN = /server password (\S+)/

export const START_TIMEOUT_MS = 90_000

export const STOP_TIMEOUT_MS = 20_000

export const EVENT_DEADLINE_MS = 120_000

export const NPM_TIMEOUT_MS = 180_000

export const MODEL_CONTEXT_LIMIT = 1_000_000

export const MODEL_OUTPUT_LIMIT = 128_000

export const ANTHROPIC_PROVIDER_PACKAGE = "@opencode/ai/providers/anthropic-compatible"

export const OPENAI_PROVIDER_PACKAGE = "@opencode/ai/providers/openai-compatible"

export const PERMISSION_WILDCARD = "*"

export const PERMISSION_SINGLE = "?"

export const WILDCARD_ESCAPE = /[.+^${}()|[\]\\]/g

export const INSTRUCTION_CANARY = "OVERSEER-INSTRUCTION-CANARY-7f3a91"

export const WAKE_TIMEOUT_MS = 90_000

export const INSTANCE_TIMEOUT_MS = 30_000

export const PROBE_WAKE_MESSAGE_ID = "msg_overseerprobe0000000000001"

export const PROBE_BUSY_MESSAGE_ID = "msg_overseerprobe0000000000002"

export const PROBE_BUSY_TEXT = "Overseer probe: the parent is still blocked on its subagent call."
