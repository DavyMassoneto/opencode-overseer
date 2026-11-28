import { WORK_TOOL_CALL } from "../work"
import { BODY_FIELD_COUNT, PROMPT_ZERO_COUNT, STEP_ONE, TOOL_CALL_FIELD_COUNT } from "./constants"
import { type PreparedEvent, type RecordedEvent } from "./types"

export function pickEvents(
  events: ReadonlyArray<PreparedEvent>,
  indexes: ReadonlyArray<number>,
): ReadonlyArray<PreparedEvent> {
  const picked: Array<PreparedEvent> = []
  for (const index of indexes) {
    const event = events[index]
    if (event) {
      picked.push(event)
    }
  }
  return picked
}

export function fieldsOf(events: ReadonlyArray<PreparedEvent>): number {
  let total = PROMPT_ZERO_COUNT
  for (const event of events) {
    if (event.kind === WORK_TOOL_CALL) {
      total += TOOL_CALL_FIELD_COUNT
    } else {
      total += BODY_FIELD_COUNT
    }
  }
  return total
}

export function shortenedOf(recorded: ReadonlyArray<RecordedEvent>): number {
  let shortened = PROMPT_ZERO_COUNT
  for (const item of recorded) {
    if (item.truncated) {
      shortened += STEP_ONE
    }
  }
  return shortened
}
