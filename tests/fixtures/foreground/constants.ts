export const NOTICE_DESCRIPTION = "Overseer: shell longo do subagente"

export const DEFAULT_THRESHOLD_SECONDS = 2

export const NOTICE_TEXT_PATTERN =
  /^Filho (ses_[^:]+): shell em primeiro plano havia (\d+) s às (\d{2}:\d{2}:\d{2}Z)\. Operação: (.+)\.$/

export const QUICK_COMMAND = "powershell.exe -NoProfile -NonInteractive -Command Write-Output overseer-quick-done"

export const FAILING_COMMAND = "powershell.exe -NoProfile -NonInteractive -Command exit 1"

export const OBSERVATION_WINDOW_MS = 4_000

export const DELEGATION_TIMEOUT_MS = 90_000

export const NOTICE_TIMEOUT_MS = 60_000
