import { type OpenCodeClient, type OpenCodeEvent } from "@opencode/client"
import { EVENT_DEADLINE_MS } from "./constants"
import { type EventPredicate, type EventStream, type MaybeEvent, type RecordedEvent, type Waiter } from "./types"

function settleWaiters(waiters: Array<Waiter>, event: OpenCodeEvent): void {
  for (const waiter of [...waiters]) {
    if (waiter.predicate(event)) {
      waiters.splice(waiters.indexOf(waiter), 1)
      waiter.resolve(event)
    }
  }
}

function recordedMatch(recorded: ReadonlyArray<RecordedEvent>, predicate: EventPredicate): MaybeEvent {
  for (const entry of recorded) {
    if (predicate(entry.event)) {
      return entry.event
    }
  }
  return null
}

function describeEvents(recorded: ReadonlyArray<RecordedEvent>): string {
  return [...new Set(recorded.map((entry) => entry.event.type))].join(", ")
}

function ignoreFailure(): void {}

async function collect(
  iterable: AsyncIterable<OpenCodeEvent>,
  recorded: Array<RecordedEvent>,
  waiters: Array<Waiter>,
): Promise<void> {
  for await (const event of iterable) {
    recorded.push({ event, at: Date.now() })
    settleWaiters(waiters, event)
  }
}

function awaitEvent(recorded: Array<RecordedEvent>, waiters: Array<Waiter>, predicate: EventPredicate, label: string) {
  const seen = recordedMatch(recorded, predicate)
  if (seen) {
    return Promise.resolve(seen)
  }
  return new Promise<OpenCodeEvent>((resolved, rejected) => {
    const waiter: Waiter = {
      predicate,
      label,
      resolve: (event) => {
        clearTimeout(timer)
        resolved(event)
      },
      reject: (error) => {
        clearTimeout(timer)
        rejected(error)
      },
    }
    const timer = setTimeout(() => {
      const index = waiters.indexOf(waiter)
      if (index >= 0) {
        waiters.splice(index, 1)
      }
      rejected(new Error(`Waited ${EVENT_DEADLINE_MS} ms for ${label}; events seen: ${describeEvents(recorded)}`))
    }, EVENT_DEADLINE_MS)
    waiters.push(waiter)
  })
}

export function startEventStream(client: OpenCodeClient): EventStream {
  const controller = new AbortController()
  const recorded: Array<RecordedEvent> = []
  const waiters: Array<Waiter> = []
  const consuming = collect(client.event.subscribe({ signal: controller.signal }), recorded, waiters)
  consuming.catch(ignoreFailure)
  return {
    events: recorded,
    waitFor: (predicate: EventPredicate, label: string) => awaitEvent(recorded, waiters, predicate, label),
    async close(): Promise<void> {
      controller.abort()
      await consuming.catch(ignoreFailure)
    },
  }
}
