import { copyFileSync, mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { QUICK_COMMAND } from "../foreground"
import {
  assertInferenceUrl,
  buildPlannedEnvironment,
  buildPreflightEnvironment,
  createRunFolderName,
  createScratchFolders,
  credentialDatabasePath,
  type EnvironmentEntry,
  OMNIROUTE_URL,
  planScratchLayout,
  readActiveOmnirouteKey,
  runPreflight,
  SCRATCH_ROOT,
  validateScratchLayout,
} from "../isolation"
import {
  buildAgents,
  buildGlobalPermissions,
  buildOmnirouteModels,
  checkServerInfo,
  FIXTURE_MODEL,
  installArtifacts,
  installedPackageDirectory,
  OVERSEER_PACKAGE_NAME,
  opencodeBinaryPath,
  packPackage,
  reservePort,
  startEventStream,
  startServer,
  stopServer,
} from "../opencode"
import { SECOND_QUICK_COMMAND } from "../review"
import { createFixtureCommand, FIXTURE_SCRIPT_NAME, openReleasePipe } from "../windows"
import {
  type ReviewGapConfiguration,
  type ReviewGapInput,
  type ReviewGapProvider,
  type ReviewGapProviders,
  type ReviewGapScenario,
} from "./types"

const REPO_ROOT = fileURLToPath(new URL("../../../", import.meta.url))
const PEER_PACKAGES = ["@opencode/plugin@2.4.2", "@opencode/schema@2.4.2", "effect@4.1.0"]
const PROVIDER_PACKAGE = "@opencode/ai/providers/openai-compatible"
const FICTITIOUS_PROVIDER = "omniroute-fictitious"
const FICTITIOUS_ENVIRONMENT_NAME = "OVERSEER_FICTITIOUS_API_KEY"
const FICTITIOUS_VALUE = "overseer-made-up-value-that-no-provider-accepts"

function judgeModelOf(input: ReviewGapInput): string {
  const slash = input.review.model.indexOf("/")
  if (input.judgeProvider === "fictitious-key") {
    return `${FICTITIOUS_PROVIDER}${input.review.model.slice(slash)}`
  }
  return input.review.model
}

function configurationOf(
  pluginDirectory: string,
  commands: ReadonlyArray<string>,
  input: ReviewGapInput,
): ReviewGapConfiguration {
  const options = {
    foreground: { enabled: input.foregroundEnabled, thresholdSeconds: input.thresholdSeconds },
    review: { ...input.review, model: judgeModelOf(input) },
  }
  const real: ReviewGapProvider = {
    name: "OmniRoute",
    env: ["OMNIROUTE_API_KEY"],
    package: PROVIDER_PACKAGE,
    settings: { baseURL: OMNIROUTE_URL },
    models: buildOmnirouteModels(),
  }
  const madeUp: ReviewGapProvider = {
    name: "OmniRoute with a made-up key",
    env: [FICTITIOUS_ENVIRONMENT_NAME],
    package: PROVIDER_PACKAGE,
    settings: { baseURL: OMNIROUTE_URL },
    models: buildOmnirouteModels(),
  }
  const providers: ReviewGapProviders =
    input.judgeProvider === "fictitious-key" ? { omniroute: real, [FICTITIOUS_PROVIDER]: madeUp } : { omniroute: real }
  return {
    plugins: [{ package: pluginDirectory, options }],
    model: FIXTURE_MODEL,
    permissions: buildGlobalPermissions(commands),
    agents: buildAgents(),
    providers,
    snapshots: false,
  }
}

function prepareLayout(): ReturnType<typeof planScratchLayout> {
  mkdirSync(SCRATCH_ROOT, { recursive: true })
  const layout = planScratchLayout(join(SCRATCH_ROOT, createRunFolderName()))
  const decision = validateScratchLayout(layout)
  if (!decision.approved) {
    throw new Error(`The scenario refuses the layout: ${decision.reasons.join(" ")}`)
  }
  return layout
}

function environmentOf(
  entries: ReadonlyArray<EnvironmentEntry>,
  input: ReviewGapInput,
): ReadonlyArray<EnvironmentEntry> {
  if (input.judgeProvider === "fictitious-key") {
    return [...entries, { name: FICTITIOUS_ENVIRONMENT_NAME, value: FICTITIOUS_VALUE }]
  }
  return entries
}

export async function startReviewGapScenario(input: ReviewGapInput): Promise<ReviewGapScenario> {
  const layout = prepareLayout()
  const preflight = await runPreflight(layout, buildPreflightEnvironment(layout))
  if (!preflight.approved) {
    throw new Error(`The preflight did not approve the run: ${preflight.reasons.join(" ")}`)
  }
  assertInferenceUrl(OMNIROUTE_URL)
  const apiKey = readActiveOmnirouteKey(credentialDatabasePath())
  createScratchFolders(layout)
  copyFileSync(
    join(REPO_ROOT, "tests", "fixtures", "windows", FIXTURE_SCRIPT_NAME),
    join(layout.project, FIXTURE_SCRIPT_NAME),
  )
  const fixtures = Array.from({ length: input.fixtureCount }, () => createFixtureCommand(layout.project))
  const commands = [...fixtures.map((fixture) => fixture.command), QUICK_COMMAND, SECOND_QUICK_COMMAND]
  const configuration = configurationOf(
    installedPackageDirectory(layout.install, OVERSEER_PACKAGE_NAME),
    commands,
    input,
  )
  writeFileSync(layout.configFile, JSON.stringify(configuration, null, 2))
  const tarball = await packPackage(REPO_ROOT, layout.install)
  await installArtifacts(layout.install, [tarball], PEER_PACKAGES)
  const pipes = fixtures.map((fixture) => openReleasePipe(fixture.pipeName))
  const port = await reservePort()
  const server = await startServer({
    binaryPath: opencodeBinaryPath(),
    cwd: layout.project,
    port,
    environment: environmentOf(buildPlannedEnvironment(layout, apiKey), input),
  })
  const info = checkServerInfo(server, layout.tempBase)
  if (!info.approved) {
    throw new Error(`The server info does not match the manifest: ${info.reasons.join(" ")}`)
  }
  const stream = startEventStream(server.client)
  return {
    server,
    stream,
    layout,
    fixtures,
    pipes,
    async close(): Promise<void> {
      await stream.close()
      await stopServer(server)
      for (const pipe of pipes) {
        await pipe.close()
      }
    },
  }
}
