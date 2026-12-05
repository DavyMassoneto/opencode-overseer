import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { Schema } from "effect"
import { expect, test } from "vitest"
import { PACK_INSPECTION, runNpm } from "../fixtures"

const PACKAGE_ROOT = fileURLToPath(new URL("../../", import.meta.url))

const FORBIDDEN_SOURCE_PATTERNS = [
  /from\s+"node:fs(\/[a-z-]+)?"/,
  /from\s+"fs(\/[a-z-]+)?"/,
  /from\s+"node:child_process"/,
  /from\s+"child_process"/,
  /require\s*\(/,
  /import\s*\(/,
]

interface SourceFile {
  path: string
  text: string
}

function readSourceFiles(directory: string): ReadonlyArray<SourceFile> {
  const sources: Array<SourceFile> = []
  for (const entry of readdirSync(directory, { recursive: true })) {
    if (typeof entry !== "string" || !entry.endsWith(".ts")) {
      continue
    }
    sources.push({ path: entry, text: readFileSync(join(directory, entry), "utf8") })
  }
  return sources
}

function findPublishViolations(files: ReadonlyArray<SourceFile>): ReadonlyArray<string> {
  const violations: Array<string> = []
  for (const file of files) {
    for (const pattern of FORBIDDEN_SOURCE_PATTERNS) {
      if (pattern.test(file.text)) {
        violations.push(`${file.path} matches ${pattern.source}`)
      }
    }
  }
  return violations
}

async function packInspection(): Promise<ReadonlyArray<string>> {
  const result = await runNpm(["pack", "--dry-run", "--json"], PACKAGE_ROOT, 60_000)
  expect(result.code).toBe(0)
  const entries = Schema.decodeUnknownSync(PACK_INSPECTION)(JSON.parse(result.stdout))
  const entry = entries.at(0)
  expect(entry).toBeDefined()
  return entry ? entry.files.map((file) => file.path) : []
}

test("the tarball carries the server entry and no tests, fixtures or probe", async () => {
  const paths = await packInspection()
  expect(paths).toContain("package.json")
  expect(paths).toContain("src/entry.ts")
  expect(paths).toContain("src/composition/compose.ts")
  expect(paths.some((path) => path.startsWith("tests/"))).toBe(false)
  expect(paths.some((path) => path.includes("contract-probe"))).toBe(false)
  expect(paths.some((path) => path.startsWith("docs/"))).toBe(false)
})

test("the published sources import no filesystem or child process module", () => {
  const sources = readSourceFiles(join(PACKAGE_ROOT, "src"))
  expect(sources.length).toBeGreaterThan(0)
  expect(findPublishViolations(sources)).toEqual([])
})

test("the source scan rejects a file that would break the rule", () => {
  const violations = findPublishViolations([
    { path: "src/example.ts", text: 'import { readFileSync } from "node:fs"' },
    { path: "src/dynamic.ts", text: 'const loaded = await import("node:child_process")' },
  ])
  expect(violations.length).toBe(2)
})

test("the manifest exposes the TypeScript entry and the alias", () => {
  const manifest = JSON.parse(readFileSync(join(PACKAGE_ROOT, "package.json"), "utf8"))
  expect(manifest.exports["."]).toBe("./src/entry.ts")
  expect(manifest.imports["#overseer/*"]).toBe("./src/*/index.ts")
  expect(manifest.files).toEqual(["src", "!src/**/tests"])
})
