import { type MaybeText, type OpenCodeHost } from "./types"

export async function readParentID(host: OpenCodeHost, sessionID: string): Promise<MaybeText> {
  try {
    const info = await host.session.get({ sessionID })
    const parentID = info.parentID
    if (typeof parentID === "string") {
      return parentID
    }
    return null
  } catch {
    return null
  }
}

export async function readPartStatus(host: OpenCodeHost, sessionID: string, callID: string): Promise<MaybeText> {
  try {
    const messages = await host.session.context({ sessionID })
    for (const message of messages) {
      if (message.type !== "assistant") {
        continue
      }
      for (const content of message.content) {
        if (content.type === "tool" && content.id === callID) {
          return content.state.status
        }
      }
    }
    return null
  } catch {
    return null
  }
}
