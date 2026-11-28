import { spawn } from "node:child_process"
import { existsSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { Schema } from "effect"
import { NPM_CLI_RELATIVE_PARTS, NPM_TIMEOUT_MS, OPENCODE_BINARY_FILE, OPENCODE_BINARY_FOLDER } from "./constants"
import { PACK_RESULT } from "./schemas"
import { type CommandResult } from "./types"

export function npmCliPath(): string {
  const nodeDirectory = dirname(process.execPath)
  for (const parts of NPM_CLI_RELATIVE_PARTS) {
    const candidate = join(nodeDirectory, ...parts)
    if (existsSync(candidate)) {
      return candidate
    }
  }
  throw new Error(`The npm cli is not installed beside ${process.execPath}.`)
}

export function opencodeBinaryPath(): string {
  const manifest = fileURLToPath(import.meta.resolve("@opencode/cli/package.json"))
  return join(dirname(manifest), OPENCODE_BINARY_FOLDER, OPENCODE_BINARY_FILE)
}

export function runNpm(arguments_: ReadonlyArray<string>, cwd: string, timeoutMs: number): Promise<CommandResult> {
  return new Promise((resolveResult, rejectResult) => {
    const child = spawn(process.execPath, [npmCliPath(), ...arguments_], {
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
      shell: false,
    })
    const timer = setTimeout(() => {
      child.kill()
      rejectResult(new Error(`npm ${arguments_[0]} did not finish in ${timeoutMs} ms.`))
    }, timeoutMs)
    let stdout = ""
    let stderr = ""
    child.stdout?.on("data", (chunk: Buffer) => {
      stdout += chunk.toString()
    })
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString()
    })
    child.once("error", (error: Error) => {
      clearTimeout(timer)
      rejectResult(error)
    })
    child.once("exit", (code) => {
      clearTimeout(timer)
      resolveResult({ code: typeof code === "number" ? code : -1, stdout, stderr })
    })
  })
}

export async function packPackage(directory: string, destination: string): Promise<string> {
  const result = await runNpm(
    ["pack", directory, "--json", "--pack-destination", destination],
    directory,
    NPM_TIMEOUT_MS,
  )
  if (result.code !== 0) {
    throw new Error(`npm pack failed in ${directory}: ${result.stderr.trim()}`)
  }
  const entries = Schema.decodeUnknownSync(PACK_RESULT)(JSON.parse(result.stdout))
  const entry = entries.at(-1)
  if (!entry) {
    throw new Error(`npm pack reported no tarball for ${directory}.`)
  }
  return join(destination, entry.filename)
}

export async function installArtifacts(
  prefix: string,
  tarballs: ReadonlyArray<string>,
  peers: ReadonlyArray<string>,
): Promise<void> {
  const result = await runNpm(
    ["install", "--prefix", prefix, "--no-audit", "--no-fund", "--loglevel", "error", ...tarballs, ...peers],
    dirname(prefix),
    NPM_TIMEOUT_MS,
  )
  if (result.code !== 0) {
    throw new Error(`npm install failed into ${prefix}: ${result.stderr.trim()}`)
  }
}

export function installedPackageDirectory(prefix: string, packageName: string): string {
  return join(prefix, "node_modules", ...packageName.split("/"))
}
