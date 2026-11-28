import { type ChildProcess, spawnSync } from "node:child_process"
import { STOP_TIMEOUT_MS } from "./constants"

export function waitForExit(child: ChildProcess): Promise<void> {
  return new Promise((exited) => {
    if (typeof child.exitCode === "number") {
      exited()
    } else {
      child.once("exit", () => exited())
    }
  })
}

export function stopProcessTree(child: ChildProcess): Promise<void> {
  const pid = child.pid
  if (typeof pid !== "number") {
    return waitForExit(child)
  }
  spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], { stdio: "ignore" })
  return waitForExitWithin(child)
}

function waitForExitWithin(child: ChildProcess): Promise<void> {
  return new Promise((exited) => {
    const timer = setTimeout(() => exited(), STOP_TIMEOUT_MS)
    child.once("exit", () => {
      clearTimeout(timer)
      exited()
    })
  })
}
