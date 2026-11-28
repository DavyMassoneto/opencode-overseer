import { type VigiaCleanup, type VigiaHost } from "./types"

export function compose(_host: VigiaHost): VigiaCleanup {
  return stopNothing
}

function stopNothing(): void {}
