import { REDACTED_SECRET, SECRET_PATTERNS } from "./constants"

export function redactSecrets(text: string): string {
  let redacted = text
  for (const pattern of SECRET_PATTERNS) {
    redacted = redacted.replace(pattern, REDACTED_SECRET)
  }
  return redacted
}
