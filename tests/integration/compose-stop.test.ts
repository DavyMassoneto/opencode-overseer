import { expect, test } from "vitest"
import { attachHooks, createLifecycle, deferTask, stopLifecycle } from "#overseer/composition"
import { type HookRegistration } from "#overseer/integration"
import { createDeferred } from "../fixtures"

test("stop runs the body once even when it is called twice", () => {
  const lifecycle = createLifecycle()
  let closed = 0
  deferTask(lifecycle, () => {
    closed += 1
  })
  stopLifecycle(lifecycle)
  stopLifecycle(lifecycle)
  expect(closed).toBe(1)
  expect(lifecycle.stopped).toBe(true)
})

test("a task deferred after stop runs at once and only once", () => {
  const lifecycle = createLifecycle()
  let closed = 0
  stopLifecycle(lifecycle)
  deferTask(lifecycle, () => {
    closed += 1
  })
  stopLifecycle(lifecycle)
  expect(closed).toBe(1)
})

test("a hook whose registration resolves after stop is disposed", async () => {
  const lifecycle = createLifecycle()
  const deferred = createDeferred()
  let disposed = 0
  const hook: HookRegistration = {
    dispose: async () => {
      disposed += 1
    },
  }
  const registration = deferred.promise.then(() => [hook])
  attachHooks(lifecycle, registration)
  stopLifecycle(lifecycle)
  deferred.resolve()
  await registration
  expect(disposed).toBe(1)
  stopLifecycle(lifecycle)
  expect(disposed).toBe(1)
})

test("a failing task neither throws nor skips the tasks after it", () => {
  const lifecycle = createLifecycle()
  let closed = 0
  deferTask(lifecycle, () => {
    throw new Error("the first stop step failed")
  })
  deferTask(lifecycle, () => {
    closed += 1
  })
  expect(() => stopLifecycle(lifecycle)).not.toThrow()
  expect(closed).toBe(1)
})
