import { expect, test } from "vitest"
import { DEFAULT_THRESHOLD_SECONDS, resolveForegroundOptions } from "#overseer/integration"

test("no options resolve to the default threshold", () => {
  const resolution = resolveForegroundOptions({})
  expect(resolution.kind).toBe("resolved")
  expect(resolution.options.thresholdMs).toBe(DEFAULT_THRESHOLD_SECONDS * 1_000)
})

test("the threshold is converted from seconds", () => {
  const resolution = resolveForegroundOptions({ foreground: { thresholdSeconds: 2 } })
  expect(resolution.kind).toBe("resolved")
  expect(resolution.options.thresholdMs).toBe(2_000)
})

test("the disabled switch rejects the module", () => {
  const resolution = resolveForegroundOptions({ foreground: { enabled: false } })
  expect(resolution.kind).toBe("rejected")
})

test("zero, negative, fractional, overflowing and mistyped thresholds are rejected", () => {
  const values = [0, -1, 1.5, 2_147_484, "2", true]
  for (const thresholdSeconds of values) {
    expect(resolveForegroundOptions({ foreground: { thresholdSeconds } }).kind).toBe("rejected")
  }
})

test("an unknown key at the root rejects the plugin options", () => {
  expect(resolveForegroundOptions({ unknown: { enabled: true } }).kind).toBe("rejected")
})

test("an unknown key inside the section rejects the module", () => {
  expect(resolveForegroundOptions({ foreground: { threshold: 2 } }).kind).toBe("rejected")
})
