import { expect, test } from "vitest"
import { resolveForegroundOptions, resolveReviewOptions } from "#overseer/integration"

test("with a valid model and no other option the review is active with the defaults", () => {
  const resolution = resolveReviewOptions({ review: { model: "omniroute/cc/claude-haiku-5-5" } })
  expect(resolution.kind).toBe("active")
  expect(resolution.options).toEqual({
    model: { providerID: "omniroute", modelID: "cc/claude-haiku-5-5" },
    workTokens: 40_000,
    toolCalls: 80,
    maxPromptBytes: 49_152,
    maxNoticesPerObjective: 3,
  })
})

test("every review option accepts its documented value", () => {
  const resolution = resolveReviewOptions({
    review: {
      enabled: true,
      model: "provider/model",
      workTokens: 1,
      toolCalls: 1,
      maxPromptBytes: 1,
      maxNoticesPerObjective: 1,
    },
  })
  expect(resolution.kind).toBe("active")
  expect(resolution.options).toEqual({
    model: { providerID: "provider", modelID: "model" },
    workTokens: 1,
    toolCalls: 1,
    maxPromptBytes: 1,
    maxNoticesPerObjective: 1,
  })
})

test("the model is split at the first slash", () => {
  const resolution = resolveReviewOptions({ review: { model: "provider/group/model" } })
  expect(resolution.kind).toBe("active")
  expect(resolution.options ? resolution.options.model : null).toEqual({
    providerID: "provider",
    modelID: "group/model",
  })
})

test("no model leaves the review inactive without a diagnostic", () => {
  const resolution = resolveReviewOptions({ review: { enabled: true } })
  expect(resolution.kind).toBe("inactive")
  expect(resolution.key).toBeNull()
  expect(resolveReviewOptions({}).kind).toBe("inactive")
})

test("enabled false leaves the review inactive", () => {
  const resolution = resolveReviewOptions({ review: { enabled: false, model: "provider/model" } })
  expect(resolution.kind).toBe("inactive")
})

test("a malformed model is rejected and names its key", () => {
  for (const model of ["provider", "/model", "provider/", "/", 7, true, null]) {
    const resolution = resolveReviewOptions({ review: { model } })
    expect(resolution.kind).toBe("rejected")
    expect(resolution.key).toBe("review.model")
  }
})

test("every numeric option rejects zero, negatives, fractions, overflow and wrong types", () => {
  const keys = ["workTokens", "toolCalls", "maxPromptBytes", "maxNoticesPerObjective"]
  const values = [0, -1, 1.5, 9_007_199_254_740_992, "2", true, null]
  for (const key of keys) {
    for (const value of values) {
      const resolution = resolveReviewOptions({ review: { model: "provider/model", [key]: value } })
      expect(resolution.kind).toBe("rejected")
      expect(resolution.key).toBe(`review.${key}`)
    }
  }
})

test("enabled rejects a value that is not a boolean", () => {
  const resolution = resolveReviewOptions({ review: { enabled: "true", model: "provider/model" } })
  expect(resolution.kind).toBe("rejected")
  expect(resolution.key).toBe("review.enabled")
})

test("an unknown key inside the block is rejected and names the key", () => {
  const resolution = resolveReviewOptions({ review: { model: "provider/model", threshold: 2 } })
  expect(resolution.kind).toBe("rejected")
  expect(resolution.key).toBe("review.threshold")
})

test("a block that is not an object is rejected without echoing its value", () => {
  const resolution = resolveReviewOptions({ review: "enabled" })
  expect(resolution.kind).toBe("rejected")
  expect(resolution.key).toBe("review")
  expect(resolution.reason.includes("enabled")).toBe(false)
})

test("an invalid review block leaves the foreground module resolved", () => {
  const resolution = resolveForegroundOptions({
    foreground: { thresholdSeconds: 2 },
    review: { workTokens: 0 },
  })
  expect(resolution.kind).toBe("resolved")
  expect(resolution.options.thresholdMs).toBe(2_000)
})

test("a disabled or invalid foreground leaves the review active when its model is valid", () => {
  const raw = { foreground: { enabled: false }, review: { model: "provider/model" } }
  expect(resolveForegroundOptions(raw).kind).toBe("rejected")
  expect(resolveReviewOptions(raw).kind).toBe("active")
  const invalid = { foreground: { thresholdSeconds: 0 }, review: { model: "provider/model" } }
  expect(resolveForegroundOptions(invalid).kind).toBe("rejected")
  expect(resolveReviewOptions(invalid).kind).toBe("active")
})

test("a review that is off, invalid or without a model leaves the foreground resolved", () => {
  for (const review of [{ enabled: false, model: "provider/model" }, { model: "provider" }, { enabled: true }]) {
    const raw = { foreground: { thresholdSeconds: 2 }, review }
    expect(resolveReviewOptions(raw).kind).not.toBe("active")
    expect(resolveForegroundOptions(raw).kind).toBe("resolved")
  }
})

test("an unknown root key still rejects the plugin options", () => {
  expect(resolveForegroundOptions({ unknown: { enabled: true } }).kind).toBe("rejected")
  expect(resolveReviewOptions({ unknown: { enabled: true } }).kind).toBe("rejected")
})
