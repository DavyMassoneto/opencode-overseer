import { expect, test } from "vitest"
import { findingText, parseOf, REF_ONE, REF_THREE, REF_TWO, REF_UNKNOWN } from "./verdict-fixtures"

test("the clear verdict is the only key of its form", () => {
  expect(parseOf('{"status":"clear"}')).toEqual({ kind: "accepted", verdict: { status: "clear" } })
})

test("the insufficient verdict is accepted", () => {
  expect(parseOf('{"status":"insufficient"}')).toEqual({ kind: "accepted", verdict: { status: "insufficient" } })
})

test("surrounding whitespace is accepted", () => {
  expect(parseOf('\n\t {"status":"clear"} \r\n')).toEqual({ kind: "accepted", verdict: { status: "clear" } })
})

test("a finding is accepted for each code", () => {
  const codes = ["scope", "constraint", "repeat", "verification"]
  for (const code of codes) {
    const evidence = code === "repeat" ? [REF_ONE, REF_TWO] : [REF_TWO]
    const reading = parseOf(findingText(code, evidence, "desvio observado"))
    expect(reading).toEqual({
      kind: "accepted",
      verdict: { status: "finding", code, evidence, reason: "desvio observado" },
    })
  }
})

test("a code fence is rejected", () => {
  expect(parseOf('```json\n{"status":"clear"}\n```')).toEqual({ kind: "rejected", category: "surrounding-text" })
})

test("text before or after the object is rejected", () => {
  expect(parseOf('veredito: {"status":"clear"}')).toEqual({ kind: "rejected", category: "surrounding-text" })
  expect(parseOf('{"status":"clear"} obrigado')).toEqual({ kind: "rejected", category: "surrounding-text" })
})

test("an extra key is rejected", () => {
  expect(parseOf('{"status":"clear","reason":"nada" }')).toEqual({ kind: "rejected", category: "excess-key" })
  expect(parseOf(findingText("scope", [REF_TWO], "x").replace("}", ',"extra":1}'))).toEqual({
    kind: "rejected",
    category: "excess-key",
  })
})

test("a duplicated key is rejected", () => {
  expect(parseOf('{"status":"clear","status":"insufficient"}')).toEqual({ kind: "rejected", category: "duplicate-key" })
})

test("an unknown status is rejected", () => {
  expect(parseOf('{"status":"talvez"}')).toEqual({ kind: "rejected", category: "unknown-status" })
})

test("an unknown code is rejected", () => {
  expect(parseOf(findingText("style", [REF_TWO], "x"))).toEqual({ kind: "rejected", category: "unknown-code" })
})

test("a wrong field type is rejected", () => {
  expect(parseOf('{"status":7}')).toEqual({ kind: "rejected", category: "wrong-type" })
  expect(parseOf('{"status":"clear"} trailing {')).toEqual({ kind: "rejected", category: "surrounding-text" })
  expect(parseOf('{"status":"finding","code":"scope","evidence":"e2","reason":"x"}')).toEqual({
    kind: "rejected",
    category: "wrong-type",
  })
})

test("the evidence list holds one to three distinct references", () => {
  expect(parseOf(findingText("scope", [], "x"))).toEqual({ kind: "rejected", category: "evidence-count" })
  expect(parseOf(findingText("scope", [REF_ONE, REF_TWO, REF_THREE, "e4"], "x"))).toEqual({
    kind: "rejected",
    category: "evidence-count",
  })
  expect(parseOf(findingText("scope", [REF_TWO, REF_TWO], "x"))).toEqual({
    kind: "rejected",
    category: "evidence-repeated",
  })
})

test("a multi-line reason is rejected", () => {
  expect(parseOf(findingText("scope", [REF_TWO], "primeira linha\nsegunda linha"))).toEqual({
    kind: "rejected",
    category: "reason-line",
  })
})

test("a reason over the limit is rejected", () => {
  expect(parseOf(findingText("scope", [REF_TWO], "x".repeat(241)))).toEqual({
    kind: "rejected",
    category: "reason-length",
  })
  expect(parseOf(findingText("scope", [REF_TWO], "x".repeat(240)))).toEqual({
    kind: "accepted",
    verdict: { status: "finding", code: "scope", evidence: [REF_TWO], reason: "x".repeat(240) },
  })
})

test("an input over the byte limit is rejected", () => {
  expect(parseOf(`{"status":"clear"}${" ".repeat(2_048)}`)).toEqual({ kind: "rejected", category: "input-over-bytes" })
  expect(parseOf(" ".repeat(100_000))).toEqual({ kind: "rejected", category: "input-over-bytes" })
})

test("an input that is not JSON is rejected", () => {
  expect(parseOf("{status: clear}")).toEqual({ kind: "rejected", category: "unreadable-output" })
})

test("a reference outside the window is rejected", () => {
  expect(parseOf(findingText("scope", [REF_UNKNOWN], "x"))).toEqual({
    kind: "rejected",
    category: "fabricated-reference",
  })
})

test("a repeat needs at least two references", () => {
  expect(parseOf(findingText("repeat", [REF_TWO], "x"))).toEqual({ kind: "rejected", category: "repeat-evidence" })
  expect(parseOf(findingText("repeat", [REF_ONE, REF_THREE], "x"))).toEqual({
    kind: "accepted",
    verdict: { status: "finding", code: "repeat", evidence: [REF_ONE, REF_THREE], reason: "x" },
  })
})
