import { createRunner, type ReviewPorts, type ReviewRunConfig } from "../internal"
import { type Review, type ReviewOptions } from "./types"

export function createReview(options: ReviewOptions, ports: ReviewPorts): Review {
  const config: ReviewRunConfig = {
    model: options.model,
    maxPromptBytes: options.maxPromptBytes,
    thresholds: { workTokens: options.workTokens, toolCalls: options.toolCalls },
    maxNoticesPerObjective: options.maxNoticesPerObjective,
  }
  return createRunner(ports, config)
}
