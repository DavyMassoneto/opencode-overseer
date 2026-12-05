import { type Confirmation, type Target } from "#overseer/modules"
import { RUNNING_STATUS } from "../constants"
import { readParentID, readPartStatus } from "../session-target"
import { type OpenCodeHost } from "../types"

export async function confirmBlocking(host: OpenCodeHost, target: Target): Promise<Confirmation> {
  const parentID = await readParentID(host, target.childID)
  if (parentID !== target.parentID) {
    return { partRunning: false }
  }
  const status = await readPartStatus(host, target.childID, target.callID)
  return { parentID: target.parentID, partRunning: status === RUNNING_STATUS }
}
