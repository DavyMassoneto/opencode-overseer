import { randomBytes } from "node:crypto"
import { createServer, type Server, type Socket } from "node:net"
import { join } from "node:path"
import { type Deferred, type DeferredSettle } from "../isolation"
import {
  FIXTURE_MARKER,
  FIXTURE_MARKER_ARGUMENT,
  FIXTURE_PIPE_ENVIRONMENT_ARGUMENT,
  FIXTURE_PIPE_PREFIX,
  FIXTURE_SCRIPT_NAME,
  POWERSHELL_EXECUTABLE,
  POWERSHELL_FLAGS,
  RELEASE_LINE,
} from "./constants"
import { type FixtureCommand, type ReleasePipe } from "./types"

export function createDeferred(): Deferred {
  let settle: DeferredSettle = doNothing
  const promise = new Promise<void>((resolve) => {
    settle = resolve
  })
  return { promise, resolve: () => settle() }
}

function doNothing(): void {}

export function createFixtureCommand(fixtureDirectory: string): FixtureCommand {
  const pipeName = `${FIXTURE_PIPE_PREFIX}${randomBytes(6).toString("hex")}`
  const scriptPath = join(fixtureDirectory, FIXTURE_SCRIPT_NAME)
  const command = [
    POWERSHELL_EXECUTABLE,
    ...POWERSHELL_FLAGS,
    FIXTURE_SCRIPT_NAME,
    FIXTURE_PIPE_ENVIRONMENT_ARGUMENT,
    pipeName,
    FIXTURE_MARKER_ARGUMENT,
    FIXTURE_MARKER,
  ].join(" ")
  return { command, scriptPath, pipeName, marker: FIXTURE_MARKER }
}

export function pipePath(name: string): string {
  return `\\\\.\\pipe\\${name}`
}

export function openReleasePipe(name: string): ReleasePipe {
  const deferred = createDeferred()
  const sockets: Array<Socket> = []
  const server: Server = createServer()
  server.on("connection", (socket: Socket) => {
    sockets.push(socket)
    deferred.resolve()
  })
  server.listen(pipePath(name))
  return {
    name,
    arrived: deferred.promise,
    release: () => releaseSockets(sockets),
    close: () => closeServer(server),
  }
}

function releaseSockets(sockets: Array<Socket>): void {
  for (const socket of sockets) {
    socket.write(RELEASE_LINE)
    socket.end()
  }
}

function closeServer(server: Server): Promise<void> {
  return new Promise((closed) => {
    server.close(() => closed())
  })
}
