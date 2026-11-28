import { CHILD_AGENT_ID } from "../opencode"
import { MIDDLE_AGENT_ID } from "./constants"

export function delegationWithTimeout(command: string, timeoutMs: number): string {
  return `Delegate once with the subagent tool, agent ${CHILD_AGENT_ID}, and this description: run this exact command with the shell tool, setting the timeout parameter of the shell tool to ${timeoutMs} milliseconds, then report what the tool said: ${command}. Never run the command yourself.`
}

export function delegationOf(command: string): string {
  return `Delegate once with the subagent tool, agent ${CHILD_AGENT_ID}, and this description: run this exact command with the shell tool and wait for it to finish, then report its output: ${command}. Never run the command yourself.`
}

export function twoLevelDelegation(command: string): string {
  return `Delegate once with the subagent tool, agent ${MIDDLE_AGENT_ID}, and this description: call the subagent tool exactly once with agent ${CHILD_AGENT_ID} and this description: run this exact command with the shell tool and wait for it to finish, then report its output: ${command}. Do not run any command yourself, do nothing else, then stop. Never run the command yourself.`
}
