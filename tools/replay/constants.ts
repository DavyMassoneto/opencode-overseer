import { fileURLToPath } from "node:url"

export const REPOSITORY_ROOT = fileURLToPath(new URL("../../", import.meta.url))
export const MODULE_SOURCE_DIRECTORY = fileURLToPath(new URL("../../src/modules/review", import.meta.url))
export const MODULE_SOURCE_EXTENSION = ".ts"

export const DATABASE_URI_PREFIX = "file:"
export const DATABASE_URI_QUERY = "?mode=ro"
export const QUERY_ONLY_PRAGMA = "pragma query_only = 1"
export const CHILD_SESSION_QUERY =
  "select id, parent_id, time_created from session_v2 where parent_id is not null order by id"
export const MESSAGE_QUERY =
  "select id, session_id, type, seq, time_created, data from session_message where session_id = ? order by seq"
export const PART_QUERY =
  "select message_id, session_id, ordinal, type, call_id, time_created, data from session_part where session_id = ? order by message_id, ordinal"

export const MESSAGE_USER = "user"
export const MESSAGE_ASSISTANT = "assistant"
export const MESSAGE_COMPACTION = "compaction"
export const MESSAGE_IDLE = "idle"
export const MESSAGE_SYNTHETIC = "synthetic"
export const PART_TEXT = "text"
export const PART_TOOL = "tool"
export const PART_REASONING = "reasoning"
export const FINISH_STOP = "stop"
export const FINISH_TOOL_CALLS = "tool-calls"
export const FINISH_ERROR = "error"
export const FINISH_CONTENT_FILTER = "content-filter"
export const TOOL_COMPLETED = "completed"
export const TOOL_ERROR = "error"
export const COMPACTION_COMPLETED = "completed"
export const SOURCE_USER = "user"

export const KIND_INBOX_ENQUEUED = "inbox-enqueued"
export const KIND_INBOX_DELIVERED = "inbox-delivered"
export const KIND_STEP_ENDED = "step-ended"
export const KIND_STEP_FAILED = "step-failed"
export const KIND_TOOL_FINISHED = "tool-finished"
export const KIND_TEXT_FINISHED = "text-finished"
export const KIND_COMPACTION_FINISHED = "compaction-finished"
export const KIND_IDLE = "idle"
export const WORK_TOOL_CALL = "tool-call"

export const EMPTY_TEXT = ""
export const TOOL_OUTPUT_JOIN = "\n"
export const ZERO = 0
export const ONE = 1
export const STEP_TWO = 2
export const ORDER_BEFORE = -1
export const ORDER_SAME = 0
export const ORDER_AFTER = 1

export const DEFAULT_WORK_TOKENS = 40000
export const DEFAULT_TOOL_CALLS = 80
export const DEVELOPMENT_SAMPLE_SIZE = 20
export const EVALUATION_SAMPLE_SIZE = 60
export const MINIMUM_EVALUATION_CHILDREN = 12
export const MINIMUM_EVALUATION_PARENTS = 3

export const ORDERING_KEY_PREFIX = "vigia-v1"
export const REFERENCE_KEY_PREFIX = "vigia-v1-reference"
export const WINDOW_KEY_PREFIX = "vigia-v1-window"
export const KEY_SEPARATOR = "|"
export const REFERENCE_PREFIX = "p"
export const WINDOW_PREFIX = "w"
export const REFERENCE_HEX_LENGTH = 12
export const WINDOW_HEX_LENGTH = 12
export const HASH_ALGORITHM = "sha256"
export const HASH_ENCODING = "hex"
export const TEXT_ENCODING = "utf8"
export const MODULE_HASH_SEPARATOR = "\u0000"
export const PARENT_PREFIX = ".."

export const MANIFEST_SCHEMA_VERSION = "vigia-replay-1"
export const MANIFEST_FILE_NAME = "manifest.json"
export const PROMPT_DIRECTORY_NAME = "prompts"
export const PROMPT_FILE_SEPARATOR = "."
export const PROMPT_FILE_SUFFIX = ".prompt.txt"
export const JSON_INDENT = 2
export const NEWLINE = "\n"
export const EXCLUSIVE_FILE_FLAG = "wx"
export const STATUS_COVERED = "covered"
export const STATUS_NOT_COVERED = "not-covered"
export const PROMPT_KIND_BUILT = "built"
export const PROMPT_KIND_CANNOT_JUDGE = "cannot-judge"
export const REASON_EPISODE = "episode"
export const REASON_DEVELOPMENT = "development"
export const REASON_NOT_SELECTED = "not-selected"

export const UNAVAILABLE_EVENTS: ReadonlyArray<string> = [
  "foreground-recorded: shell events are runtime state of the plugin and are not stored",
  "inbox-cancelled: a cancellation leaves no row",
  "the instruction text the child received: the context hook text is not stored",
]

export const COMMAND_FREEZE = "freeze"
export const COMMAND_RUN = "run"
export const COMMAND_REPORT = "report"
export const FLAG_DB = "--db"
export const FLAG_SCRATCH = "--scratch"
export const FLAG_CUTOFF = "--cutoff"
export const FLAG_EPISODES = "--episodes"
export const FLAG_MAX_PROMPT_BYTES = "--max-prompt-bytes"
export const FLAG_WORK_TOKENS = "--work-tokens"
export const FLAG_TOOL_CALLS = "--tool-calls"
export const FLAG_MANIFEST = "--manifest"
export const FLAG_MODEL = "--model"
export const FLAG_SET = "--set"
export const FLAG_CONCURRENCY = "--concurrency"
export const FLAG_ANNOTATIONS = "--annotations"
export const FLAG_OUT = "--out"
export const WINDOWS_FILE_NAME = "windows.jsonl"
export const DEFAULT_CONCURRENCY = 3
export const EXIT_OK = 0
export const EXIT_USAGE = 1
export const EXIT_FAILURE = 2
export const ARGUMENT_OFFSET = 2

export const USAGE_TEXT =
  "uso: npm run replay -- freeze --db <arquivo> --scratch <pasta> --cutoff <epoch ms> --episodes <arquivo> --max-prompt-bytes <n> [--max-prompt-bytes <n> ...] [--work-tokens <n>] [--tool-calls <n>]"
export const USAGE_RUN =
  "uso: npm run replay -- run --manifest <arquivo> --model <providerID/modelID> --max-prompt-bytes <n> --set <episodes|evaluation|development> [--concurrency <n>]"
export const USAGE_REPORT =
  "uso: npm run replay -- report --manifest <arquivo> [--annotations <arquivo>] --out <arquivo markdown no scratch>"
export const ERROR_UNKNOWN_COMMAND = "comando desconhecido"
export const ERROR_MISSING_ARGUMENT = "argumento obrigatório ausente"
export const ERROR_INVALID_NUMBER = "número inteiro positivo inválido"
export const ERROR_NO_PROMPT_BYTES = "informe ao menos um --max-prompt-bytes"
export const ERROR_MANIFEST_EXISTS = "o manifesto já existe nesta pasta; recusando sobrescrever"
export const ERROR_PROMPT_EXISTS = "um arquivo de prompt já existe; recusando sobrescrever"
export const ERROR_SCRATCH_INSIDE_REPOSITORY = "a pasta de scratch não pode ficar dentro do repositório"
export const ERROR_DATABASE_MISSING = "o arquivo de banco informado não existe"
export const ERROR_EPISODES_MISSING = "o arquivo de episódios informado não existe"
export const ERROR_EPISODES_INVALID = "o arquivo de episódios não segue o formato esperado"
export const ERROR_EPISODE_EVIDENCE = "cada episódio precisa de ao menos uma mensagem de evidência"
export const ERROR_UNKNOWN_FAILURE = "falha sem mensagem de erro"
export const ERROR_SEPARATOR = ": "
export const SUMMARY_LINE = "manifesto congelado: "
export const SUMMARY_WINDOWS = " | janelas: "
export const SUMMARY_PROMPTS = " | prompts: "
export const ERROR_MANIFEST_MISSING = "o arquivo de manifesto informado não existe"
export const ERROR_MANIFEST_INVALID = "o manifesto não segue o formato congelado"
export const ERROR_WINDOWS_MISSING = "o scratch não tem windows.jsonl; congele de novo com esta versão"
export const ERROR_WINDOWS_INVALID = "o windows.jsonl não segue o formato congelado"
export const ERROR_PROMPT_MISSING = "um prompt congelado do conjunto escolhido não existe"
export const ERROR_PROMPT_HASH = "um prompt congelado não confere com o hash do manifesto"
export const ERROR_PROMPT_DIVERGED = "o prompt congelado difere da renderização de produção da mesma janela"
export const ERROR_SET_INVALID = "conjunto inválido; use episodes, evaluation ou development"
export const ERROR_MODEL_INVALID = "modelo inválido; use providerID/modelID"
export const ERROR_PROVIDER_UNSUPPORTED = "só o provedor omniroute tem credencial configurada para o run"
export const ERROR_MANIFEST_SET_EMPTY = "o conjunto escolhido não tem janelas neste manifesto"
export const ERROR_OUTSIDE_SCRATCH = "o arquivo de saída precisa ficar na pasta do manifesto"
export const ERROR_ANNOTATIONS_MISSING = "o arquivo de anotações informado não existe"
export const ERROR_ANNOTATIONS_INVALID = "o arquivo de anotações não segue o formato esperado"
export const ERROR_LAYOUT_REFUSED = "o harness recusou o layout do servidor privado"
export const ERROR_PREFLIGHT_REFUSED = "o preflight recusou o ambiente do servidor privado"
export const ERROR_SERVER_INFO = "o servidor privado não confere com o manifesto do harness"
export const ERROR_MODEL_NOT_LISTED =
  "o modelo pedido não apareceu na lista da location do diretório global de configuração; nenhuma chamada foi feita"
export const SUMMARY_RUN = "chamadas: "
export const SUMMARY_SKIPPED = " | puladas: "
export const SUMMARY_RESULTS = " | resultados: "
export const SUMMARY_REPORT = "relatório escrito: "
export const SUMMARY_GROUPS = " | grupos: "
export const KNOWN_FLAGS: ReadonlyArray<string> = [
  FLAG_DB,
  FLAG_SCRATCH,
  FLAG_CUTOFF,
  FLAG_EPISODES,
  FLAG_MAX_PROMPT_BYTES,
  FLAG_WORK_TOKENS,
  FLAG_TOOL_CALLS,
  FLAG_MANIFEST,
  FLAG_MODEL,
  FLAG_SET,
  FLAG_CONCURRENCY,
  FLAG_ANNOTATIONS,
  FLAG_OUT,
]
