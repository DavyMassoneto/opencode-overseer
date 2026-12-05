import { copyFileSync, mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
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
  type AgentMap,
  buildAgents,
  buildGlobalPermissions,
  buildOmnirouteModels,
  CHILD_AGENT_ID,
  checkServerInfo,
  createTestSession,
  FIXTURE_MODEL,
  installArtifacts,
  installedPackageDirectory,
  OVERSEER_PACKAGE_NAME,
  opencodeBinaryPath,
  PARENT_AGENT_ID,
  type PermissionRule,
  packPackage,
  promptSession,
  reservePort,
  startEventStream,
  startServer,
  stopServer,
} from "../opencode"
import { createFixtureCommand, FIXTURE_SCRIPT_NAME, type FixtureCommand, openReleasePipe } from "../windows"
import { FAILING_COMMAND, QUICK_COMMAND } from "./constants"
import { type Scenario, type ScenarioConfiguration, type ScenarioInput } from "./types"

const REPO_ROOT = fileURLToPath(new URL("../../../", import.meta.url))
const PEER_PACKAGES = ["@opencode/plugin@2.4.2", "@opencode/schema@2.4.2", "effect@4.1.0"]

function configurationOf(
  pluginDirectory: string,
  commands: ReadonlyArray<string>,
  input: ScenarioInput,
): ScenarioConfiguration {
  const agents = buildAgents()
  const child = agents[CHILD_AGENT_ID]
  const delegateRule: PermissionRule = { action: "subagent", resource: CHILD_AGENT_ID, effect: "allow" }
  const childPermissions = input.childMayDelegate ? [...child.permissions, delegateRule] : child.permissions
  const childAgent = { ...child, permissions: childPermissions }
  const agentMap: AgentMap = { ...agents, [CHILD_AGENT_ID]: childAgent }
  const plugins = [
    {
      package: pluginDirectory,
      options: { foreground: { enabled: input.enabled, thresholdSeconds: input.thresholdSeconds } },
    },
  ]
  return {
    plugins,
    model: FIXTURE_MODEL,
    permissions: buildGlobalPermissions(commands),
    agents: agentMap,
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

function commandSet(fixtures: ReadonlyArray<FixtureCommand>): ReadonlyArray<string> {
  return [...fixtures.map((fixture) => fixture.command), QUICK_COMMAND, FAILING_COMMAND]
}

export async function startScenario(input: ScenarioInput): Promise<Scenario> {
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
  const fixtures = [createFixtureCommand(layout.project), createFixtureCommand(layout.project)].slice(
    0,
    input.blockingCalls,
  )
  const configuration = configurationOf(
    installedPackageDirectory(layout.install, OVERSEER_PACKAGE_NAME),
    commandSet(fixtures),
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

export async function promptAgent(scenario: Scenario, sessionID: string, text: string): Promise<void> {
  await promptSession(scenario.server.client, sessionID, text)
}

export async function newSession(scenario: Scenario, directory: string, title: string): Promise<string> {
  const info = await createTestSession(scenario.server.client, { directory, title, agent: PARENT_AGENT_ID })
  return info.id
}
