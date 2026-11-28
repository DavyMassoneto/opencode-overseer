import { randomBytes } from "node:crypto"
import { mkdirSync } from "node:fs"
import { type Plugin } from "@opencode/plugin"
import { Schema } from "effect"
import { INSTANCE_BYTES, KIND_DISPOSE, KIND_SETUP, PROBE_OPTIONS } from "./constants"
import { watchEvents } from "./events"
import { registerHooks } from "./hooks"
import { emitRecord, ignoreFailure, runCatalogGenerateProbe, runGenerationProbe, runModelProbe } from "./probes"
import { emptyFields, type MaybeText, type ProbeRuntime } from "./types"

function workspaceOf(host: Plugin.Context): MaybeText {
  const workspaceID = host.location.workspaceID
  return typeof workspaceID === "string" ? workspaceID : null
}

export function setupProbe(host: Plugin.Context): Plugin.Cleanup {
  const options = Schema.decodeUnknownSync(PROBE_OPTIONS)(host.options)
  mkdirSync(options.directory, { recursive: true })
  const runtime: ProbeRuntime = {
    host,
    directory: options.directory,
    instance: randomBytes(INSTANCE_BYTES).toString("hex"),
    location: host.location.directory,
  }
  const controller = new AbortController()
  const setup = emptyFields()
  setup.kind = KIND_SETUP
  setup.workspaceID = workspaceOf(host)
  setup.text = `${host.app.name} ${host.app.version}`
  emitRecord(runtime, setup)
  registerHooks(runtime).catch(ignoreFailure)
  watchEvents(runtime, controller.signal)
  runGenerationProbe(runtime).catch(ignoreFailure)
  runCatalogGenerateProbe(runtime).catch(ignoreFailure)
  runModelProbe(runtime).catch(ignoreFailure)
  return () => {
    controller.abort()
    const disposed = emptyFields()
    disposed.kind = KIND_DISPOSE
    emitRecord(runtime, disposed)
  }
}
