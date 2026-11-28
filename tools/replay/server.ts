import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { type ModelInfo, type OpenCodeClient, type OpenCodeEvent } from "@opencode/client"
import {
  assertInferenceUrl,
  buildPlannedEnvironment,
  buildPreflightEnvironment,
  createRunFolderName,
  createScratchFolders,
  credentialDatabasePath,
  OMNIROUTE_KEY_ENVIRONMENT,
  OMNIROUTE_URL,
  planScratchLayout,
  readActiveOmnirouteKey,
  runPreflight,
  SCRATCH_ROOT,
  validateScratchLayout,
} from "#fixtures/isolation"
import {
  checkServerInfo,
  type EventStream,
  MODEL_CONTEXT_LIMIT,
  MODEL_OUTPUT_LIMIT,
  OPENAI_PROVIDER_PACKAGE,
  opencodeBinaryPath,
  PROVIDER_ID,
  reservePort,
  startEventStream,
  startServer,
  stopServer,
} from "#fixtures/opencode"
import {
  EMPTY_TEXT,
  ERROR_LAYOUT_REFUSED,
  ERROR_MODEL_NOT_LISTED,
  ERROR_PREFLIGHT_REFUSED,
  ERROR_PROVIDER_UNSUPPORTED,
  ERROR_SEPARATOR,
  ERROR_SERVER_INFO,
  JSON_INDENT,
  TEXT_ENCODING,
} from "./constants"
import { type JudgeModel, type JudgeRuntime, MODEL_UPDATED_EVENT } from "./evaluation"
import { hasModel, isSameDirectory } from "./predicates"

export async function startJudgeServer(model: JudgeModel): Promise<JudgeRuntime> {
  if (model.providerID !== PROVIDER_ID) {
    throw new Error(ERROR_PROVIDER_UNSUPPORTED + ERROR_SEPARATOR + model.providerID)
  }
  mkdirSync(SCRATCH_ROOT, { recursive: true })
  const layout = planScratchLayout(join(SCRATCH_ROOT, createRunFolderName()))
  const decision = validateScratchLayout(layout)
  if (!decision.approved) {
    throw new Error(ERROR_LAYOUT_REFUSED + ERROR_SEPARATOR + decision.reasons.join(" "))
  }
  const preflight = await runPreflight(layout, buildPreflightEnvironment(layout))
  if (!preflight.approved) {
    throw new Error(ERROR_PREFLIGHT_REFUSED + ERROR_SEPARATOR + preflight.reasons.join(" "))
  }
  assertInferenceUrl(OMNIROUTE_URL)
  const apiKey = readActiveOmnirouteKey(credentialDatabasePath())
  createScratchFolders(layout)
  writeConfiguration(layout.configFile, model)
  const port = await reservePort()
  const server = await startServer({
    binaryPath: opencodeBinaryPath(),
    cwd: layout.project,
    port,
    environment: buildPlannedEnvironment(layout, apiKey),
  })
  const info = checkServerInfo(server, layout.tempBase)
  if (!info.approved) {
    await stopServer(server)
    throw new Error(ERROR_SERVER_INFO + ERROR_SEPARATOR + info.reasons.join(" "))
  }
  const stream = startEventStream(server.client)
  await waitForModel(server.client, stream, model, layout.configDir)
  return { server, stream, layout }
}

export async function stopJudgeServer(runtime: JudgeRuntime): Promise<void> {
  await runtime.stream.close()
  await stopServer(runtime.server)
}

function writeConfiguration(path: string, model: JudgeModel): void {
  const modelConfiguration = {
    name: model.id,
    package: OPENAI_PROVIDER_PACKAGE,
    limit: { context: MODEL_CONTEXT_LIMIT, output: MODEL_OUTPUT_LIMIT },
  }
  const configuration = {
    model: `${model.providerID}/${model.id}`,
    providers: {
      [model.providerID]: {
        name: model.providerID,
        env: [OMNIROUTE_KEY_ENVIRONMENT],
        package: OPENAI_PROVIDER_PACKAGE,
        settings: { baseURL: OMNIROUTE_URL },
        models: Object.fromEntries([[model.id, modelConfiguration]]),
      },
    },
    snapshots: false,
  }
  writeFileSync(path, JSON.stringify(configuration, null, JSON_INDENT), TEXT_ENCODING)
}

async function waitForModel(
  client: OpenCodeClient,
  stream: EventStream,
  model: JudgeModel,
  directory: string,
): Promise<void> {
  await listModels(client, directory)
  await stream.waitFor(
    (event) => event.type === MODEL_UPDATED_EVENT && isSameDirectory(locationDirectoryOf(event), directory),
    "the model registration for the global configuration location",
  )
  if (!hasModel(await listModels(client, directory), model)) {
    throw new Error(`${ERROR_MODEL_NOT_LISTED + ERROR_SEPARATOR}${model.providerID}/${model.id}`)
  }
}

function locationDirectoryOf(event: OpenCodeEvent): string {
  if ("location" in event) {
    const location = event.location
    if (location && typeof location.directory === "string") {
      return location.directory
    }
  }
  return EMPTY_TEXT
}

async function listModels(client: OpenCodeClient, directory: string): Promise<ReadonlyArray<ModelInfo>> {
  const response = await client.model.list({ location: { directory } })
  return response.data
}
