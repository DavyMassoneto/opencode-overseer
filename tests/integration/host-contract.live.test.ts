import { copyFileSync, mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { expect, test } from "vitest"
import {
  assertInferenceUrl,
  buildPlannedEnvironment,
  buildPreflightEnvironment,
  buildTestConfiguration,
  checkServerInfo,
  createFixtureCommand,
  createRunFolderName,
  createScratchFolders,
  createTestSession,
  credentialDatabasePath,
  FIXTURE_SCRIPT_NAME,
  INSTANCE_TIMEOUT_MS,
  INSTRUCTION_CANARY,
  installArtifacts,
  installedPackageDirectory,
  OMNIROUTE_URL,
  OVERSEER_PACKAGE_NAME,
  opencodeBinaryPath,
  openReleasePipe,
  PARENT_AGENT_ID,
  PROBE_PACKAGE_NAME,
  PROBE_WAKE_MESSAGE_ID,
  packPackage,
  planScratchLayout,
  probeSecondLocation,
  promptSession,
  readActiveOmnirouteKey,
  readProbeRecords,
  reservePort,
  runPreflight,
  SCRATCH_ROOT,
  settleWithin,
  startEventStream,
  startServer,
  stopServer,
  validateScratchLayout,
  WAKE_TIMEOUT_MS,
  waitForProbeRecord,
  withDeadline,
} from "../fixtures"

const REPO_ROOT = fileURLToPath(new URL("../../", import.meta.url))
const PEER_PACKAGES = ["@opencode/plugin@2.4.2", "@opencode/schema@2.4.2", "effect@4.1.0"]

test("measures the OpenCode 2.4.2 plugin contract on a private server", async () => {
  mkdirSync(SCRATCH_ROOT, { recursive: true })
  const layout = planScratchLayout(join(SCRATCH_ROOT, createRunFolderName()))
  expect(validateScratchLayout(layout).reasons).toEqual([])
  expect((await runPreflight(layout, buildPreflightEnvironment(layout))).reasons).toEqual([])

  assertInferenceUrl(OMNIROUTE_URL)
  const apiKey = readActiveOmnirouteKey(credentialDatabasePath())

  createScratchFolders(layout)
  copyFileSync(
    join(REPO_ROOT, "tests", "fixtures", "windows", FIXTURE_SCRIPT_NAME),
    join(layout.project, FIXTURE_SCRIPT_NAME),
  )
  writeFileSync(join(layout.project, "AGENTS.md"), `# Fixture instructions\n\n${INSTRUCTION_CANARY}\n`)

  const fixture = createFixtureCommand(layout.project)
  const configuration = buildTestConfiguration({
    pluginDirectory: installedPackageDirectory(layout.install, OVERSEER_PACKAGE_NAME),
    probeDirectory: installedPackageDirectory(layout.install, PROBE_PACKAGE_NAME),
    probeRecords: layout.probe,
    baseUrl: OMNIROUTE_URL,
    fixtureCommands: [fixture.command],
  })
  writeFileSync(layout.configFile, JSON.stringify(configuration, null, 2))

  const tarball = await packPackage(REPO_ROOT, layout.install)
  const probeTarball = await packPackage(join(REPO_ROOT, "tests", "fixtures", "contract-probe"), layout.install)
  await installArtifacts(layout.install, [tarball, probeTarball], PEER_PACKAGES)

  const pipe = openReleasePipe(fixture.pipeName)
  const port = await reservePort()
  const server = await startServer({
    binaryPath: opencodeBinaryPath(),
    cwd: layout.project,
    port,
    environment: buildPlannedEnvironment(layout, apiKey),
  })
  expect(checkServerInfo(server, layout.tempBase).reasons).toEqual([])
  const stream = startEventStream(server.client)
  const evidence: Array<string> = [`server: pid ${server.pid} ${server.info.version}`]
  try {
    const parent = await createTestSession(server.client, {
      directory: layout.project,
      title: "overseer phase0 parent",
      agent: PARENT_AGENT_ID,
      metadata: { overseerProbeWake: "true" },
    })
    const delegation = `Delegate once with the subagent tool, agent overseer-test-child, and this description: run this exact command with the shell tool and wait for it to finish, then report its output: ${fixture.command}. Never run the command yourself.`
    await promptSession(server.client, parent.id, delegation)

    const childCreated = await stream.waitFor(
      (event) => event.type === "session.created" && event.data.parentID === parent.id,
      "child session created",
    )
    const childID = childCreated.type === "session.created" ? childCreated.data.sessionID : ""

    const shellCreated = await stream.waitFor((event) => event.type === "shell.created", "shell.created")
    const shellID = shellCreated.type === "shell.created" ? shellCreated.data.info.id : ""
    const started = shellCreated.type === "shell.created" ? shellCreated.data.info.time.started : 0
    evidence.push(`shell.created: ${shellID !== "" ? "observed" : "absent"} started=${started}`)
    await withDeadline(pipe.arrived, "the fixture blocked on its pipe", INSTANCE_TIMEOUT_MS)

    const shellProgress = await waitForProbeRecord(
      layout.probe,
      (record) => record.kind === "event:session.tool.progress" && typeof record.shellID === "string",
      INSTANCE_TIMEOUT_MS,
    )
    const callID = shellProgress ? String(shellProgress.callID) : ""
    const contextRecord = await waitForProbeRecord(
      layout.probe,
      (record) => record.kind === "probe.context" && record.callID === callID,
      INSTANCE_TIMEOUT_MS,
    )
    expect(contextRecord).not.toBeNull()
    const part = contextRecord ? String(contextRecord.partStatus) : "absent"
    evidence.push(`context while blocked: part=${part} call=${callID} shell=${String(shellProgress?.shellID)}`)

    const parentIdle = await waitForProbeRecord(
      layout.probe,
      (record) => record.kind === "hook.idle" && record.sessionID === parent.id,
      WAKE_TIMEOUT_MS,
    )
    evidence.push(`parent idle with child blocked: background=${parentIdle ? String(parentIdle.text) : "absent"}`)

    const firstWake = await waitForProbeRecord(
      layout.probe,
      (record) => record.kind === "probe.synthetic" && record.sessionID === parent.id && record.count === 1,
      WAKE_TIMEOUT_MS,
    )
    const secondWake = await waitForProbeRecord(
      layout.probe,
      (record) => record.kind === "probe.synthetic" && record.sessionID === parent.id && record.count === 2,
      WAKE_TIMEOUT_MS,
    )
    expect(firstWake).not.toBeNull()
    evidence.push(
      `idle wake: first=${String(firstWake?.messageID)} repeated=${secondWake ? String(secondWake.errorTag) : "no record"}`,
    )
    const answered = await settleWithin(
      stream.waitFor((event) => event.type === "session.text.ended", "parent answer while blocked"),
      WAKE_TIMEOUT_MS,
    )
    evidence.push(`parent answered while blocked: ${answered ? "yes" : "no"}`)
    const wakeDeliveries = readProbeRecords(layout.probe).filter(
      (record) => record.kind === "event:session.inbox.enqueued" && record.messageID === PROBE_WAKE_MESSAGE_ID,
    ).length
    evidence.push(`enqueued with the probe id: ${wakeDeliveries}`)

    pipe.release()
    await stream.waitFor((event) => event.type === "shell.exited", "shell.exited")
    await stream.waitFor((event) => event.type === "session.tool.success", "tool.success")
    const childIdle = await waitForProbeRecord(
      layout.probe,
      (record) => record.kind === "hook.idle" && record.sessionID === childID,
      INSTANCE_TIMEOUT_MS,
    )
    evidence.push(`child idle after release: ${childIdle ? "observed" : "absent"}`)

    const altSetup = await probeSecondLocation({
      client: server.client,
      project: layout.projectAlt,
      agent: PARENT_AGENT_ID,
      probeDirectory: layout.probe,
      timeoutMs: WAKE_TIMEOUT_MS,
    })
    evidence.push(`second location instance: ${altSetup ? "observed" : "absent"}`)
    await server.client.location.reload()
    const reloadSetup = await waitForProbeRecord(
      layout.probe,
      (record) => record.kind === "setup" && record.at > (altSetup ? altSetup.at : 0),
      INSTANCE_TIMEOUT_MS,
    )
    evidence.push(`instance after reload: ${reloadSetup ? "observed" : "absent"}`)

    const generate = await waitForProbeRecord(
      layout.probe,
      (record) => record.kind === "probe.generate.text",
      WAKE_TIMEOUT_MS,
    )
    const failedGenerate = await waitForProbeRecord(
      layout.probe,
      (record) => record.kind === "probe.generate.failure",
      WAKE_TIMEOUT_MS,
    )
    expect(generate).not.toBeNull()
    evidence.push(`generate.text: ${String(generate?.errorTag)} chars=${String(generate?.count)}`)
    const catalog = await waitForProbeRecord(
      layout.probe,
      (record) => record.kind === "probe.generate.catalog",
      WAKE_TIMEOUT_MS,
    )
    evidence.push(`generate.text catalog model: tag=${String(catalog?.errorTag)} chars=${String(catalog?.count)}`)
    evidence.push(
      `generate.text failure: tag=${String(failedGenerate?.errorTag)} status=${String(failedGenerate?.status)}`,
    )
    evidence.push(
      `probe kinds: ${[...new Set(readProbeRecords(layout.probe).map((record) => record.kind))].join(" | ")}`,
    )
  } finally {
    writeFileSync(join(layout.root, "evidence.md"), evidence.join("\n"))
    await stream.close()
    await stopServer(server)
    await pipe.close()
  }
})
