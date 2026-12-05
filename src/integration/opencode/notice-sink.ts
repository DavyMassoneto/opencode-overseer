import { type Notice } from "#overseer/modules"
import { SYNTHETIC_DELIVERY, SYNTHETIC_RESUME } from "./constants"
import { type OpenCodeHost } from "./types"

export async function deliverNotice(host: OpenCodeHost, notice: Notice): Promise<void> {
  await host.session.synthetic({
    sessionID: notice.sessionID,
    id: notice.id,
    text: notice.text,
    description: notice.description,
    metadata: {
      kind: notice.metadata.kind,
      childID: notice.metadata.childID,
      messageID: notice.metadata.messageID,
      callID: notice.metadata.callID,
      operationClass: notice.metadata.operationClass,
    },
    delivery: SYNTHETIC_DELIVERY,
    resume: SYNTHETIC_RESUME,
  })
}
