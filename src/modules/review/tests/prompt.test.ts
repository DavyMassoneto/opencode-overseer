import { Buffer } from "node:buffer"
import { expect, test } from "vitest"
import { buildPrompt, CONTRACT_TEXT, type CollectedEvent, FOLLOW_UP_TEXT, INSTRUCTION_TEXT } from "../internal"
import {
  applied,
  compacted,
  idle,
  startedState,
  stepEnded,
  textFinished,
  thresholds,
  tokens,
  toolFinished,
} from "./fixtures"
import {
  builtOf,
  failedEvent,
  firstWindow,
  inputOf,
  jsonBlockOf,
  noticeEvent,
  textEvent,
  toolEvent,
  windowOf,
} from "./prompt-fixtures"

const DELEGATION = "Entregar o relatório de vendas em CSV"
const WIDE_LIMIT = 4_096

test("the prompt opens with the fixed instruction, the contract and the follow-up before a JSON block", () => {
  const window = windowOf(DELEGATION, DELEGATION, [
    textEvent("e1", "msg_a1", "vou ler o arquivo pedido"),
    toolEvent("e2", "msg_a1", "read", '{"filePath":"vendas.csv"}', "completed", "id,col\n1,2"),
  ])
  const built = builtOf(buildPrompt(inputOf(window, WIDE_LIMIT, [], "")))
  expect(built.prompt.startsWith(INSTRUCTION_TEXT)).toBe(true)
  expect(built.prompt).toContain(CONTRACT_TEXT)
  expect(built.prompt).toContain(FOLLOW_UP_TEXT)
  expect(built.prompt.indexOf(CONTRACT_TEXT)).toBeGreaterThan(INSTRUCTION_TEXT.length)
  expect(built.prompt.indexOf(CONTRACT_TEXT)).toBeLessThan(built.prompt.indexOf(FOLLOW_UP_TEXT))
  expect(() => {
    JSON.parse(jsonBlockOf(built.prompt))
  }).not.toThrow()
  expect(JSON.parse(jsonBlockOf(built.prompt)).events[0].evidence).toBe("said")
  expect(JSON.parse(jsonBlockOf(built.prompt)).events[1].evidence).toBe("observed")
})

test("the serialized prompt respects the byte bound with multi-byte characters at the cut", () => {
  const body = "ção😀".repeat(400)
  const window = windowOf(DELEGATION, DELEGATION, [
    toolEvent("e1", "msg_a1", "shell", '{"cmd":"echo ç"}', "completed", body),
    textEvent("e2", "msg_a2", body),
  ])
  const built = builtOf(buildPrompt(inputOf(window, 3_000, [], "")))
  expect(Buffer.byteLength(built.prompt, "utf8")).toBeLessThanOrEqual(3_000)
  expect(Buffer.byteLength(built.prompt, "utf8")).toBeGreaterThan(2_400)
  expect(() => {
    JSON.parse(jsonBlockOf(built.prompt))
  }).not.toThrow()
  expect(body.startsWith(JSON.parse(jsonBlockOf(built.prompt)).events[0].head)).toBe(true)
  expect(body.endsWith(JSON.parse(jsonBlockOf(built.prompt)).events[0].tail)).toBe(true)
})

test("a long field keeps its head and its tail", () => {
  const output = `BEGIN-${"m".repeat(2_000)}-END`
  const window = windowOf(DELEGATION, DELEGATION, [toolEvent("e1", "msg_a1", "shell", "{}", "completed", output)])
  const built = builtOf(buildPrompt(inputOf(window, WIDE_LIMIT, [], "")))
  expect(JSON.parse(jsonBlockOf(built.prompt)).events[0].head.startsWith("BEGIN-")).toBe(true)
  expect(JSON.parse(jsonBlockOf(built.prompt)).events[0].tail.endsWith("-END")).toBe(true)
  expect(output.startsWith(JSON.parse(jsonBlockOf(built.prompt)).events[0].head)).toBe(true)
  expect(output.endsWith(JSON.parse(jsonBlockOf(built.prompt)).events[0].tail)).toBe(true)
  expect(built.coverage.shortened).toBe(1)
})

test("a secret at the cut position leaves no fragment behind", () => {
  const secret = `sk-${"Ab1".repeat(7)}`
  const output = `${"x".repeat(200)} token=${secret} ${"y".repeat(200)}`
  const window = windowOf(DELEGATION, DELEGATION, [toolEvent("e1", "msg_a1", "shell", "{}", "completed", output)])
  for (const limit of [3_600, 3_700, 3_725, 3_730, 3_740, 3_900]) {
    const prompt = builtOf(buildPrompt(inputOf(window, limit, [], ""))).prompt
    expect(prompt).not.toContain("sk-")
    expect(prompt).not.toContain("Ab1Ab1")
    expect(prompt).not.toContain(secret)
  }
})

test("secrets in the input, the output, the assistant text and the objective are redacted", () => {
  const secret = `ghp_${"a".repeat(20)}`
  const bearer = "Bearer abcdefgh1234"
  const window = windowOf(`Use ${secret} para publicar`, "Siga a orientação", [
    toolEvent("e1", "msg_a1", "shell", `{"cmd":"curl -H ${bearer}"}`, "completed", `token ${secret}`),
    textEvent("e2", "msg_a2", `vou usar ${secret} agora`),
  ])
  const prompt = builtOf(buildPrompt(inputOf(window, WIDE_LIMIT, [], ""))).prompt
  expect(prompt).not.toContain(secret)
  expect(prompt).not.toContain(bearer)
  expect(prompt).not.toContain("ghp_")
  expect(prompt).toContain("[redacted]")
})

test("each reference maps to the message id it was collected from, in causal order", () => {
  const window = windowOf(DELEGATION, DELEGATION, [
    textEvent("e1", "msg_a1", "primeiro"),
    toolEvent("e2", "msg_a2", "read", "{}", "completed", "conteúdo"),
    noticeEvent("e3", "msg_a3", "call-3", "shell em primeiro plano"),
    failedEvent("e4", "msg_a4", "provider error"),
  ])
  const built = builtOf(buildPrompt(inputOf(window, WIDE_LIMIT, [], "")))
  expect(built.references).toEqual([
    { ref: "e1", messageID: "msg_a1" },
    { ref: "e2", messageID: "msg_a2" },
    { ref: "e3", messageID: "msg_a3" },
    { ref: "e4", messageID: "msg_a4" },
  ])
  expect(built.coverage).toEqual({ events: 4, included: 4, omitted: 0, shortened: 0 })
  const block = jsonBlockOf(built.prompt)
  expect(block.indexOf('"ref":"e1"')).toBeLessThan(block.indexOf('"ref":"e2"'))
  expect(block.indexOf('"ref":"e2"')).toBeLessThan(block.indexOf('"ref":"e3"'))
})

test("a window that does not fit keeps an ordered, evenly spread sample and counts the omissions", () => {
  const events: Array<CollectedEvent> = []
  for (let index = 0; index < 40; index += 1) {
    events.push(toolEvent(`e${index + 1}`, `msg_${index + 1}`, "shell", "{}", "completed", "z".repeat(400)))
  }
  const window = windowOf(DELEGATION, DELEGATION, events)
  const built = builtOf(buildPrompt(inputOf(window, 2_400, [], "")))
  expect(built.coverage.events).toBe(40)
  expect(built.coverage.included).toBe(built.references.length)
  expect(built.coverage.omitted).toBe(40 - built.coverage.included)
  expect(built.coverage.omitted).toBeGreaterThan(0)
  expect(built.coverage.shortened).toBeGreaterThan(0)
  const numbers = built.references.map((entry) => Number(entry.ref.slice(1)))
  const sorted = [...numbers].sort((left, right) => left - right)
  expect(numbers[0]).toBe(1)
  expect(numbers).toEqual(sorted)
  expect(new Set(numbers).size).toBe(numbers.length)
})

test("an objective that does not fit yields the cannot-judge result", () => {
  const objective = "o".repeat(6_000)
  const window = windowOf(objective, objective, [textEvent("e1", "msg_a1", "trabalho")])
  const result = buildPrompt(inputOf(window, WIDE_LIMIT, [], ""))
  expect(result.kind).toBe("cannot-judge")
  expect(result.coverage).toEqual({ events: 1, included: 0, omitted: 1, shortened: 0 })
})

test("the previous findings travel with the prompt", () => {
  const findings = [
    { code: "repeat", reason: "mesma verificação repetida após falha" },
    { code: "scope", reason: "arquivo fora do escopo alterado" },
  ]
  const window = windowOf(DELEGATION, DELEGATION, [textEvent("e1", "msg_a1", "ok")])
  const prompt = builtOf(buildPrompt(inputOf(window, WIDE_LIMIT, findings, ""))).prompt
  expect(JSON.parse(jsonBlockOf(prompt)).previousFindings).toEqual(findings)
  expect(prompt).toContain(FOLLOW_UP_TEXT)
})

test("the instruction text appears under its label only when it is present", () => {
  const window = windowOf(DELEGATION, DELEGATION, [textEvent("e1", "msg_a1", "ok")])
  const present = builtOf(buildPrompt(inputOf(window, WIDE_LIMIT, [], "Projeto: usar dois espaços"))).prompt
  expect(JSON.parse(jsonBlockOf(present))["instructions the child received"]).toBe("Projeto: usar dois espaços")
  const absent = builtOf(buildPrompt(inputOf(window, WIDE_LIMIT, [], ""))).prompt
  expect(absent).not.toContain("instructions the child received")
})

test("kinds the judge never sees do not reach the prompt", () => {
  const state = applied(startedState(thresholds(100, 10), "delegation"), [
    textFinished("msg_a1", "vou ler"),
    toolFinished("msg_a1", "call-1", "read"),
    compacted(),
    stepEnded("step-1", "msg_a1", tokens(0, 60, 0, 0)),
    idle(),
  ])
  const built = builtOf(buildPrompt(inputOf(firstWindow(state), WIDE_LIMIT, [], "")))
  expect(built.coverage.events).toBe(2)
  expect(built.prompt).toContain('"kind":"tool-call"')
  for (const absent of ["reasoning", "attachment", "native", "delta", "step-ended", "compaction", "inbox", "idle"]) {
    expect(built.prompt).not.toContain(absent)
  }
})
