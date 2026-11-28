import { existsSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"
import { DatabaseSync } from "node:sqlite"
import { Schema } from "effect"
import {
  CREDENTIAL_DATABASE_PARTS,
  CREDENTIAL_INTEGRATION,
  CREDENTIAL_QUERY,
  INFERENCE_URL_ENVIRONMENT,
  OMNIROUTE_URL,
} from "./constants"
import { CREDENTIAL_ROW, STORED_CREDENTIAL } from "./schemas"

export function credentialDatabasePath(): string {
  return join(homedir(), ...CREDENTIAL_DATABASE_PARTS)
}

export function assertInferenceUrl(url: string): void {
  if (url.length === 0) {
    throw new Error(`Set ${INFERENCE_URL_ENVIRONMENT} to the provider's https base URL; the live run fails closed.`)
  }
  const parsed = new URL(url)
  const expected = new URL(OMNIROUTE_URL)
  if (parsed.protocol !== "https:") {
    throw new Error(`The inference URL ${url} is not https.`)
  }
  if (parsed.host !== expected.host) {
    throw new Error(`The inference URL ${url} is not the authorized host ${expected.host}.`)
  }
}

export function readActiveOmnirouteKey(databasePath: string): string {
  if (!existsSync(databasePath)) {
    throw new Error(`The credential database ${databasePath} does not exist; the live run fails closed.`)
  }
  const database = new DatabaseSync(databasePath, { readOnly: true })
  try {
    database.exec("pragma query_only = 1")
    const row = database.prepare(CREDENTIAL_QUERY).get(CREDENTIAL_INTEGRATION)
    const record = Schema.decodeUnknownSync(CREDENTIAL_ROW)(row)
    const credential = Schema.decodeUnknownSync(STORED_CREDENTIAL)(JSON.parse(record.value))
    if (credential.key.trim().length === 0) {
      throw new Error(`The active ${CREDENTIAL_INTEGRATION} credential is empty; there is no fallback.`)
    }
    return credential.key.trim()
  } finally {
    database.close()
  }
}
