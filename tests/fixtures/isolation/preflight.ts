import { spawn } from "node:child_process"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { Schema } from "effect"
import { OPENCODE_APPLICATION_FOLDER, PREFLIGHT_TIMEOUT_MS, SCRATCH_ROOT } from "./constants"
import { environmentObject } from "./environment"
import { canonicalPath, isInside, isWithin } from "./manifest"
import { PREFLIGHT_REPORT } from "./schemas"
import { type EnvironmentEntry, type PreflightDecision, type PreflightReport, type ScratchLayout } from "./types"

export const PREFLIGHT_ENTRY_PATH = fileURLToPath(new URL("./preflight-entry.ts", import.meta.url))

export function checkPreflightReport(layout: ScratchLayout, report: PreflightReport): PreflightDecision {
  const expected = [
    { name: "homedir", expected: layout.home, actual: report.homedir },
    { name: "tmpdir", expected: layout.tempBase, actual: report.tmpdir },
    { name: "configDir", expected: layout.configDir, actual: report.configDir },
    { name: "databaseFile", expected: layout.databaseFile, actual: report.databaseFile },
    { name: "appData", expected: layout.appData, actual: report.appData },
    { name: "localAppData", expected: layout.localAppData, actual: report.localAppData },
    { name: "roots.data", expected: join(layout.dataBase, OPENCODE_APPLICATION_FOLDER), actual: report.roots.data },
    { name: "roots.cache", expected: join(layout.cacheBase, OPENCODE_APPLICATION_FOLDER), actual: report.roots.cache },
    {
      name: "roots.config",
      expected: join(layout.configBase, OPENCODE_APPLICATION_FOLDER),
      actual: report.roots.config,
    },
    { name: "roots.state", expected: join(layout.stateBase, OPENCODE_APPLICATION_FOLDER), actual: report.roots.state },
    { name: "roots.tmp", expected: join(layout.tempBase, OPENCODE_APPLICATION_FOLDER), actual: report.roots.tmp },
  ]
  const reasons: Array<string> = []
  for (const item of expected) {
    if (item.actual !== item.expected) {
      reasons.push(`The preflight resolved ${item.name} to ${item.actual}, not ${item.expected}.`)
    }
    if (!isInside(canonicalPath(SCRATCH_ROOT), canonicalPath(item.actual))) {
      reasons.push(`The preflight resolved ${item.name} to ${item.actual}, outside the approved scratch root.`)
    }
  }
  if (!isWithin(canonicalPath(SCRATCH_ROOT), canonicalPath(report.cwd))) {
    reasons.push(`The preflight ran in ${report.cwd}, outside the approved scratch root.`)
  }
  return { approved: reasons.length === 0, reasons }
}

export function runPreflightChild(entries: ReadonlyArray<EnvironmentEntry>): Promise<PreflightReport> {
  return new Promise((resolveReport, rejectReport) => {
    const child = spawn(process.execPath, [PREFLIGHT_ENTRY_PATH], {
      cwd: SCRATCH_ROOT,
      env: environmentObject(entries),
      stdio: ["ignore", "pipe", "pipe"],
    })
    const timer = setTimeout(() => {
      child.kill()
      rejectReport(new Error(`The preflight did not finish in ${PREFLIGHT_TIMEOUT_MS} ms.`))
    }, PREFLIGHT_TIMEOUT_MS)
    let output = ""
    let failure = ""
    child.stderr?.on("data", (chunk: Buffer) => {
      failure += chunk.toString()
    })
    child.stdout?.on("data", (chunk: Buffer) => {
      output += chunk.toString()
    })
    child.once("exit", (code) => {
      clearTimeout(timer)
      if (code !== 0) {
        rejectReport(new Error(`The preflight process exited with code ${code}: ${failure.trim()}`))
      } else {
        resolveReport(Schema.decodeUnknownSync(PREFLIGHT_REPORT)(JSON.parse(output)))
      }
    })
  })
}

export async function runPreflight(
  layout: ScratchLayout,
  entries: ReadonlyArray<EnvironmentEntry>,
): Promise<PreflightDecision> {
  const report = await runPreflightChild(entries)
  return checkPreflightReport(layout, report)
}
