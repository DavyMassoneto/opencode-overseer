import { type ChildProcess, spawn } from "node:child_process"
import { createServer } from "node:net"
import { join } from "node:path"
import { OpenCode } from "@opencode/client"
import { environmentObject, FORBIDDEN_PORT, type PreflightDecision } from "../isolation"
import { buildServeArguments } from "./configuration"
import {
  LISTENING_PATTERN,
  OPENCODE_APP_FOLDER,
  OPENCODE_VERSION,
  PASSWORD_PATTERN,
  START_TIMEOUT_MS,
} from "./constants"
import { stopProcessTree } from "./process"
import {
  type ListeningAddress,
  type ListeningState,
  type MaybeAddress,
  type RunningServer,
  type ServerInput,
} from "./types"

export function reservePort(): Promise<number> {
  return new Promise((reserved, rejected) => {
    const probe = createServer()
    probe.once("error", rejected)
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address()
      probe.close(() => undefined)
      if (typeof address === "string" || !address) {
        rejected(new Error("The harness could not reserve a local TCP port."))
      } else if (address.port === FORBIDDEN_PORT) {
        rejected(new Error(`The reserved port ${address.port} is the real OpenCode service port.`))
      } else {
        reserved(address.port)
      }
    })
  })
}

export function basicAuthHeader(password: string): string {
  return `Basic ${Buffer.from(`opencode:${password}`).toString("base64")}`
}

function readListening(state: ListeningState): MaybeAddress {
  if (!state.baseUrl || !state.password) {
    return null
  }
  return { baseUrl: state.baseUrl, password: state.password }
}

function readLines(lines: ReadonlyArray<string>, state: ListeningState): void {
  for (const line of lines) {
    const listeningUrl = LISTENING_PATTERN.exec(line)?.at(1)
    if (typeof listeningUrl === "string") {
      state.baseUrl = listeningUrl
    }
    const passwordValue = PASSWORD_PATTERN.exec(line)?.at(1)
    if (typeof passwordValue === "string") {
      state.password = passwordValue
    }
  }
}

function waitForListening(child: ChildProcess): Promise<ListeningAddress> {
  return new Promise((resolved, rejected) => {
    const state: ListeningState = { baseUrl: null, password: null }
    let buffered = ""
    const timer = setTimeout(() => {
      rejected(new Error(`The test server did not print its address in ${START_TIMEOUT_MS} ms.`))
    }, START_TIMEOUT_MS)
    child.stdout?.on("data", (chunk: Buffer) => {
      buffered += chunk.toString()
      const lines = buffered.split("\n")
      const tail = lines.pop()
      buffered = typeof tail === "string" ? tail : ""
      readLines(lines, state)
      const listening = readListening(state)
      if (listening) {
        clearTimeout(timer)
        resolved(listening)
      }
    })
    child.once("exit", (code) => {
      clearTimeout(timer)
      rejected(new Error(`The test server exited with code ${String(code)} before it listened.`))
    })
  })
}

export async function startServer(input: ServerInput): Promise<RunningServer> {
  if (input.port === FORBIDDEN_PORT) {
    throw new Error(`The harness refuses the real OpenCode service port ${FORBIDDEN_PORT}.`)
  }
  const child = spawn(input.binaryPath, buildServeArguments(input.port), {
    cwd: input.cwd,
    env: environmentObject(input.environment),
    stdio: ["ignore", "pipe", "pipe"],
  })
  const pid = child.pid
  if (typeof pid !== "number") {
    throw new Error("The test server started without a process id.")
  }
  const listening = await waitForListening(child)
  const client = OpenCode.make({
    baseUrl: listening.baseUrl,
    headers: { authorization: basicAuthHeader(listening.password) },
  })
  const info = await client.server.info()
  return { baseUrl: listening.baseUrl, password: listening.password, info, client, child, pid }
}

export function checkServerInfo(server: RunningServer, expectedTemp: string): PreflightDecision {
  const reasons: Array<string> = []
  if (server.info.pid !== server.pid) {
    reasons.push(`The server reported pid ${server.info.pid}, not the spawned ${server.pid}.`)
  }
  if (server.info.version !== OPENCODE_VERSION) {
    reasons.push(`The server reported version ${server.info.version}, not ${OPENCODE_VERSION}.`)
  }
  const expected = join(expectedTemp, OPENCODE_APP_FOLDER)
  if (server.info.paths.tmp !== expected) {
    reasons.push(`The server reported tmp ${server.info.paths.tmp}, not the isolated ${expected}.`)
  }
  return { approved: reasons.length === 0, reasons }
}

export function stopServer(server: RunningServer): Promise<void> {
  return stopProcessTree(server.child)
}
