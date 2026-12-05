import { existsSync, mkdirSync, rmSync, symlinkSync } from "node:fs"
import { dirname, join } from "node:path"
import { afterAll, expect, test } from "vitest"
import {
  buildAgents,
  buildGlobalPermissions,
  buildPreflightEnvironment,
  buildTestConfiguration,
  canonicalPath,
  checkPreflightReport,
  createFixtureCommand,
  createRunFolderName,
  DARWIN_PLATFORM,
  DARWIN_SYSTEM_CONFIG_DIRECTORY,
  DATABASE_ENVIRONMENT,
  DATABASE_FILE_NAME,
  DIRECTORY_LINK_TYPE,
  environmentObject,
  hasPermissionAllowed,
  isWithin,
  LINUX_PLATFORM,
  LINUX_SYSTEM_CONFIG_DIRECTORY,
  OPENCODE_APPLICATION_FOLDER,
  PROGRAM_DATA_ENVIRONMENT,
  planScratchLayout,
  runPreflightChild,
  SCRATCH_ROOT,
  systemConfigDirectory,
  validateScratchLayout,
  WINDOWS_PLATFORM,
} from "../fixtures"

const created: Array<string> = []

function track(path: string): string {
  created.push(path)
  return path
}

afterAll(() => {
  for (const path of created.reverse()) {
    rmSync(path, { recursive: true, force: true })
  }
})

test("approves a fresh run folder without creating it", () => {
  mkdirSync(SCRATCH_ROOT, { recursive: true })
  const layout = planScratchLayout(join(SCRATCH_ROOT, createRunFolderName()))
  const decision = validateScratchLayout(layout)
  expect(decision.reasons).toEqual([])
  expect(decision.approved).toBe(true)
  expect(existsSync(layout.root)).toBe(false)
})

test("checks the machine-wide configuration directory each platform uses", () => {
  const empty = environmentObject([])
  expect(systemConfigDirectory(LINUX_PLATFORM, empty)).toBe(LINUX_SYSTEM_CONFIG_DIRECTORY)
  expect(systemConfigDirectory(DARWIN_PLATFORM, empty)).toBe(DARWIN_SYSTEM_CONFIG_DIRECTORY)
  expect(systemConfigDirectory(WINDOWS_PLATFORM, empty)).toBeNull()
  const windows = environmentObject([{ name: PROGRAM_DATA_ENVIRONMENT, value: "C:\\ProgramData" }])
  expect(systemConfigDirectory(WINDOWS_PLATFORM, windows)).toBe(join("C:\\ProgramData", OPENCODE_APPLICATION_FOLDER))
})

test("rejects a run root outside the approved scratch", () => {
  const layout = planScratchLayout(join(dirname(SCRATCH_ROOT), "scratch-escape"))
  const decision = validateScratchLayout(layout)
  expect(decision.approved).toBe(false)
  expect(decision.reasons.join(" ")).toContain("approved scratch root")
})

test("rejects a run root that already exists", () => {
  mkdirSync(SCRATCH_ROOT, { recursive: true })
  const root = track(join(SCRATCH_ROOT, createRunFolderName()))
  mkdirSync(root)
  const decision = validateScratchLayout(planScratchLayout(root))
  expect(decision.approved).toBe(false)
  expect(decision.reasons.join(" ")).toContain("already exists")
})

test("rejects an ancestor junction before anything is created", () => {
  mkdirSync(SCRATCH_ROOT, { recursive: true })
  const target = track(join(SCRATCH_ROOT, createRunFolderName()))
  mkdirSync(target)
  const link = track(join(SCRATCH_ROOT, `${createRunFolderName()}-link`))
  symlinkSync(target, link, DIRECTORY_LINK_TYPE)
  const root = join(link, "run")
  const decision = validateScratchLayout(planScratchLayout(root))
  expect(decision.approved).toBe(false)
  expect(decision.reasons.join(" ")).toContain("link or junction")
  expect(existsSync(root)).toBe(false)
})

test("the preflight process resolves every root inside the run folder and writes nothing", async () => {
  mkdirSync(SCRATCH_ROOT, { recursive: true })
  const layout = planScratchLayout(join(SCRATCH_ROOT, createRunFolderName()))
  const report = await runPreflightChild(buildPreflightEnvironment(layout))
  const decision = checkPreflightReport(layout, report)
  expect(decision.reasons).toEqual([])
  expect(isWithin(canonicalPath(SCRATCH_ROOT), canonicalPath(report.cwd))).toBe(true)
  expect(existsSync(layout.root)).toBe(false)
})

test("rejects a database path that is not the planned one", async () => {
  mkdirSync(SCRATCH_ROOT, { recursive: true })
  const layout = planScratchLayout(join(SCRATCH_ROOT, createRunFolderName()))
  const entries = buildPreflightEnvironment(layout).map((entry) =>
    entry.name === DATABASE_ENVIRONMENT
      ? { name: entry.name, value: join(dirname(SCRATCH_ROOT), DATABASE_FILE_NAME) }
      : entry,
  )
  const report = await runPreflightChild(entries)
  const decision = checkPreflightReport(layout, report)
  expect(decision.approved).toBe(false)
  expect(decision.reasons.join(" ")).toContain("databaseFile")
  expect(decision.reasons.join(" ")).toContain("outside the approved scratch root")
})

test("rejects a preflight report whose working directory escaped the scratch", async () => {
  mkdirSync(SCRATCH_ROOT, { recursive: true })
  const layout = planScratchLayout(join(SCRATCH_ROOT, createRunFolderName()))
  const report = await runPreflightChild(buildPreflightEnvironment(layout))
  const decision = checkPreflightReport(layout, { ...report, cwd: dirname(SCRATCH_ROOT) })
  expect(decision.approved).toBe(false)
  expect(decision.reasons.join(" ")).toContain("outside the approved scratch root")
})

test("the generated policy allows only the fixture command and the parent delegation", () => {
  const layout = planScratchLayout(join(SCRATCH_ROOT, createRunFolderName()))
  const fixture = createFixtureCommand(layout.fixture)
  const rules = buildGlobalPermissions([fixture.command])
  expect(hasPermissionAllowed(rules, "shell", fixture.command)).toBe(true)
  expect(hasPermissionAllowed(rules, "shell", "rm -rf C:/Windows")).toBe(false)
  expect(hasPermissionAllowed(rules, "edit", "C:/Windows/Temp/a.txt")).toBe(false)
  expect(hasPermissionAllowed(rules, "external_directory", "*")).toBe(false)
  expect(hasPermissionAllowed(rules, "read", "C:/Windows/win.ini")).toBe(false)
  const parent = [...rules, ...buildAgents()["overseer-test-parent"].permissions]
  expect(hasPermissionAllowed(parent, "subagent", "overseer-test-child")).toBe(true)
  expect(hasPermissionAllowed(parent, "subagent", "build")).toBe(false)
})

test("the generated configuration mirrors the provider and names the variables, never the key", () => {
  const layout = planScratchLayout(join(SCRATCH_ROOT, createRunFolderName()))
  const configuration = buildTestConfiguration({
    pluginDirectory: join(layout.install, "node_modules", "@davy121", "opencode-overseer"),
    probeDirectory: join(layout.install, "node_modules", "@davy121", "opencode-overseer-contract-probe"),
    probeRecords: layout.probe,
    baseUrl: "https://inference.example/v1",
    fixtureCommands: [createFixtureCommand(layout.fixture).command],
  })
  expect(configuration.providers.omniroute.env).toEqual(["OMNIROUTE_API_KEY"])
  expect(configuration.providers.omniroute.settings.baseURL).toBe("https://inference.example/v1")
  expect(configuration.model).toBe("omniroute/cc/claude-haiku-5-5")
  expect(configuration.agents["overseer-test-child"].mode).toBe("subagent")
  expect(configuration.snapshots).toBe(false)
  expect(JSON.stringify(configuration).includes("OMNIROUTE_API_KEY=")).toBe(false)
})
