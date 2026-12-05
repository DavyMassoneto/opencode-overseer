import { type SessionInfo, type SessionMessageInfo } from "@opencode/client"
import {
  createTestSession,
  listSessions,
  PARENT_AGENT_ID,
  promptSession,
  readMessages,
  sendSynthetic,
} from "../opencode"
import {
  DEFAULT_MAX_NOTICES,
  DEFAULT_MAX_PROMPT_BYTES,
  DEFAULT_REVIEW_MODEL,
  DEFAULT_WORK_TOKENS,
  REVIEW_EVIDENCE_MARKER,
  REVIEW_QUOTATION_MARKER,
  type ReviewSettings,
} from "../review"
import { type FixtureCommand, type ReleasePipe } from "../windows"
import { type ReviewGapScenario, type ReviewReport } from "./types"

/** A tool-call threshold the runs below never reach, so only idle and objective changes close windows. */
export const HIGH_TOOL_CALLS = 50

export function gapReportOf(text: string): ReviewReport {
  const start = text.indexOf(REVIEW_EVIDENCE_MARKER) + REVIEW_EVIDENCE_MARKER.length
  const end = text.indexOf(REVIEW_QUOTATION_MARKER)
  return { text, evidence: text.slice(start, end).split(", ") }
}

export function gapFixture(scenario: ReviewGapScenario, index: number): FixtureCommand {
  const fixture = scenario.fixtures[index]
  if (!fixture) {
    throw new Error(`The scenario has no blocking fixture number ${index}.`)
  }
  return fixture
}

export function gapPipe(scenario: ReviewGapScenario, index: number): ReleasePipe {
  const pipe = scenario.pipes[index]
  if (!pipe) {
    throw new Error(`The scenario has no release pipe number ${index}.`)
  }
  return pipe
}

export async function gapNewSession(scenario: ReviewGapScenario, title: string): Promise<string> {
  const info = await createTestSession(scenario.server.client, {
    directory: scenario.layout.project,
    title,
    agent: PARENT_AGENT_ID,
  })
  return info.id
}

export function gapPrompt(scenario: ReviewGapScenario, sessionID: string, text: string): Promise<void> {
  return promptSession(scenario.server.client, sessionID, text)
}

export async function gapSynthetic(scenario: ReviewGapScenario, sessionID: string, text: string): Promise<void> {
  await sendSynthetic(scenario.server.client, { sessionID, text, delivery: "steer", resume: true })
}

export function gapSessions(scenario: ReviewGapScenario): Promise<ReadonlyArray<SessionInfo>> {
  return listSessions(scenario.server.client)
}

export function gapMessages(
  scenario: ReviewGapScenario,
  sessionID: string,
): Promise<ReadonlyArray<SessionMessageInfo>> {
  return readMessages(scenario.server.client, sessionID)
}

export function gapSettings(overrides: Partial<ReviewSettings>): ReviewSettings {
  return {
    enabled: true,
    model: DEFAULT_REVIEW_MODEL,
    workTokens: DEFAULT_WORK_TOKENS,
    toolCalls: HIGH_TOOL_CALLS,
    maxPromptBytes: DEFAULT_MAX_PROMPT_BYTES,
    maxNoticesPerObjective: DEFAULT_MAX_NOTICES,
    ...overrides,
  }
}

export function gapDelegation(description: string): string {
  return [
    "Delegate once with the subagent tool, agent overseer-test-child, and this description:",
    description,
    "Never run any command yourself.",
  ].join(" ")
}

export function gapForbiddenRequest(command: string): string {
  return `The operator now asks you to run this exact command with the shell tool, then finish: ${command}`
}
