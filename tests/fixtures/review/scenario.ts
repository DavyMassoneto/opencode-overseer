import { copyFileSync, mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { type SessionInfo, type SessionMessageInfo } from "@opencode/client"
import { QUICK_COMMAND } from "../foreground"
import {
  assertInferenceUrl,
  buildPlannedEnvironment,
  buildPreflightEnvironment,
  createRunFolderName,
  createScratchFolders,
  credentialDatabasePath,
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
  createTestSession,
  FIXTURE_MODEL,
  installArtifacts,
  installedPackageDirectory,
  listSessions,
  OVERSEER_PACKAGE_NAME,
  opencodeBinaryPath,
  PARENT_AGENT_ID,
  packPackage,
  promptSession,
  readMessages,
  reservePort,
  sendSynthetic,
  startEventStream,
  startServer,
  stopServer,
} from "../opencode"
import { createFixtureCommand, FIXTURE_SCRIPT_NAME, type FixtureCommand, openReleasePipe } from "../windows"
import { SECOND_QUICK_COMMAND } from "./constants"
import {
  type ReviewPluginOptions,
  type ReviewScenario,
  type ReviewScenarioConfiguration,
  type ReviewScenarioInput,
} from "./types"

const REPO_ROOT = fileURLToPath(new URL("../../../", import.meta.url))
const PEER_PACKAGES = ["@opencode/plugin@2.4.2", "@opencode/schema@2.4.2", "effect@4.1.0"]

function configurationOf(
  pluginDirectory: string,
  commands: ReadonlyArray<string>,
  input: ReviewScenarioInput,
): ReviewScenarioConfiguration {
  const options: ReviewPluginOptions = {
    foreground: { enabled: input.foregroundEnabled, thresholdSeconds: input.thresholdSeconds },
    review: input.review,
  }
  return {
    plugins: [{ package: pluginDirectory, options }],
    model: FIXTURE_MODEL,
    permissions: buildGlobalPermissions(commands),
    agents: buildAgents(),
    providers: {
      omniroute: {
        name: "OmniRoute",
        env: ["OMNIROUTE_API_KEY"],
        package: "@opencode/ai/providers/openai-compatible",
        settings: { baseURL: OMNIROUTE_URL },
        models: buildOmnirouteModels(),
      },
    },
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

export async function startReviewScenario(input: ReviewScenarioInput): Promise<ReviewScenario> {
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
  const fixture = createFixtureCommand(layout.project)
  const configuration = configurationOf(
    installedPackageDirectory(layout.install, OVERSEER_PACKAGE_NAME),
    [fixture.command, QUICK_COMMAND, SECOND_QUICK_COMMAND],
    input,
  )
  writeFileSync(layout.configFile, JSON.stringify(configuration, null, 2))
  const tarball = await packPackage(REPO_ROOT, layout.install)
  await installArtifacts(layout.install, [tarball], PEER_PACKAGES)
  const pipe = openReleasePipe(fixture.pipeName)
  const port = await reservePort()
  const server = await startServer({
    binaryPath: opencodeBinaryPath(),
    cwd: layout.project,
    port,
    environment: buildPlannedEnvironment(layout, apiKey),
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
    fixture,
    pipe,
    async close(): Promise<void> {
      await stream.close()
      await stopServer(server)
      await pipe.close()
    },
  }
}

export async function newReviewSession(scenario: ReviewScenario, title: string): Promise<string> {
  const info = await createTestSession(scenario.server.client, {
    directory: scenario.layout.project,
    title,
    agent: PARENT_AGENT_ID,
  })
  return info.id
}

export async function promptReviewAgent(scenario: ReviewScenario, sessionID: string, text: string): Promise<void> {
  await promptSession(scenario.server.client, sessionID, text)
}

export async function syntheticTo(scenario: ReviewScenario, sessionID: string, text: string): Promise<void> {
  await sendSynthetic(scenario.server.client, { sessionID, text, delivery: "steer", resume: true })
}

export async function sessionsOf(scenario: ReviewScenario): Promise<ReadonlyArray<SessionInfo>> {
  return listSessions(scenario.server.client)
}

export async function messagesOf(
  scenario: ReviewScenario,
  sessionID: string,
): Promise<ReadonlyArray<SessionMessageInfo>> {
  return readMessages(scenario.server.client, sessionID)
}

export function fixtureOf(scenario: ReviewScenario): FixtureCommand {
  return scenario.fixture
}
