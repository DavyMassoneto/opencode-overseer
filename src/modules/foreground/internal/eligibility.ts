import { type Eligibility, type Observation } from "./types"

export function eligibilityOf(observation: Observation): Eligibility {
  if (observation.tool !== "shell") {
    return "ineligible"
  }
  if (observation.codemode === true) {
    return "ineligible"
  }
  if (observation.background === true) {
    return "ineligible"
  }
  return "eligible"
}
