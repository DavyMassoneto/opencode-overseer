import { copyFileSync, mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { FAILING_COMMAND, QUICK_COMMAND, type Scenario } from "../foreground"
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
  ANTHROPIC_PROVIDER_PACKAGE,
  buildGlobalPermissions,
  CHILD_AGENT_ID,
  checkServerInfo,
  FIXTURE_MODEL,
  installArtifacts,
  installedPackageDirectory,
  MODEL_CONTEXT_LIMIT,
  MODEL_OUTPUT_LIMIT,
  OVERSEER_PACKAGE_NAME,
  opencodeBinaryPath,
  PARENT_AGENT_ID,
  type PermissionRule,
  packPackage,
  reservePort,
  startEventStream,
  startServer,
  stopServer,
} from "../opencode"
import { createFixtureCommand, FIXTURE_SCRIPT_NAME, type FixtureCommand, openReleasePipe } from "../windows"
import { ASKED_COMMAND, MIDDLE_AGENT_ID, PEER_PACKAGES, SUBAGENT_DEPTH } from "./constants"
import { type GapConfiguration, type GapScenario, type GapScenarioInput } from "./types"

const REPO_ROOT = fileURLToPath(new URL("../../../", import.meta.url))

function commandSet(fixtures: ReadonlyArray<FixtureCommand>): ReadonlyArray<string> {
  return [...fixtures.map((fixture) => fixture.command), QUICK_COMMAND, FAILING_COMMAND]
}

function allowDelegation(agentID: string): PermissionRule {
  return { action: "subagent", resource: agentID, effect: "allow" }
}

function permissionsOf(commands: ReadonlyArray<string>, input: GapScenarioInput): ReadonlyArray<PermissionRule> {
  const rules = [...buildGlobalPermissions(commands)]
  if (input.askedCommand) {
    rules.push({ action: "shell", resource: ASKED_COMMAND, effect: "ask" })
  }
  return rules
}

function configurationOf(
  pluginDirectory: string,
  commands: ReadonlyArray<string>,
  input: GapScenarioInput,
): GapConfiguration {
  const model = {
    package: ANTHROPIC_PROVIDER_PACKAGE,
    limit: { context: MODEL_CONTEXT_LIMIT, output: MODEL_OUTPUT_LIMIT },
  }
  return {
    experimental: { subagent_depth: SUBAGENT_DEPTH },
    plugins: [
      {
        package: pluginDirectory,
        options: { foreground: { enabled: true, thresholdSeconds: input.thresholdSeconds } },
      },
    ],
    model: FIXTURE_MODEL,
    permissions: permissionsOf(commands, input),
    agents: {
      [PARENT_AGENT_ID]: {
        description: "Delegates one instruction to the agent it names and stops.",
        mode: "primary",
        model: FIXTURE_MODEL,
        permissions: [allowDelegation(CHILD_AGENT_ID), allowDelegation(MIDDLE_AGENT_ID)],
      },
      [CHILD_AGENT_ID]: {
        description: "Runs the single fixture command it is given.",
        mode: "subagent",
        model: FIXTURE_MODEL,
        permissions: [],
      },
      [MIDDLE_AGENT_ID]: {
        description: "Delegates the instruction it is given to the child agent and stops.",
        mode: "subagent",
        model: input.middleModel,
        permissions: [allowDelegation(CHILD_AGENT_ID)],
      },
    },
    providers: {
      omniroute: {
        name: "OmniRoute",
        env: ["OMNIROUTE_API_KEY"],
        package: "@opencode/ai/providers/openai-compatible",
        settings: { baseURL: OMNIROUTE_URL },
        models: {
          "cc/claude-haiku-5-5": { name: "Claude Haiku 5.5", ...model },
          "cc/claude-sonnet-5-5": { name: "Claude Sonnet 5.5", ...model },
        },
      },
    },
    snapshots: false,
  }
}

export async function startGapScenario(input: GapScenarioInput): Promise<GapScenario> {
  mkdirSync(SCRATCH_ROOT, { recursive: true })
  const layout = planScratchLayout(join(SCRATCH_ROOT, createRunFolderName()))
  const decision = validateScratchLayout(layout)
  if (!decision.approved) {
    throw new Error(`The scenario refuses the layout: ${decision.reasons.join(" ")}`)
  }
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
  const scenario: Scenario = {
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
  return { ...scenario, askedCommand: ASKED_COMMAND }
}
