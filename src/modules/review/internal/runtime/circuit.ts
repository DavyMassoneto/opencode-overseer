import {
  CATEGORY_AUTHENTICATION_FAILURE,
  CATEGORY_MODEL_NOT_FOUND,
  CATEGORY_SUCCESS,
  DIAGNOSTIC_KIND,
  DIAGNOSTIC_PREFIX,
  DIAGNOSTIC_SUFFIX,
  ONE,
  TRANSIENT_FAILURE_LIMIT,
  ZERO,
} from "./constants"
import { type CircuitState, type CircuitTransition, type DiagnosticRecord, type JudgeOutcomeCategory } from "./types"

export function closedCircuit(): CircuitState {
  return { open: false, consecutive: ZERO }
}

export function recordJudgeOutcome(state: CircuitState, category: JudgeOutcomeCategory): CircuitTransition {
  if (state.open) {
    return { state, diagnostic: null }
  }
  if (category === CATEGORY_SUCCESS) {
    return { state: closedCircuit(), diagnostic: null }
  }
  if (category === CATEGORY_AUTHENTICATION_FAILURE || category === CATEGORY_MODEL_NOT_FOUND) {
    return openedTransition(state, category)
  }
  const consecutive = state.consecutive + ONE
  if (consecutive >= TRANSIENT_FAILURE_LIMIT) {
    return openedTransition({ open: false, consecutive }, category)
  }
  return { state: { open: false, consecutive }, diagnostic: null }
}

function openedTransition(state: CircuitState, category: JudgeOutcomeCategory): CircuitTransition {
  const record: DiagnosticRecord = {
    kind: DIAGNOSTIC_KIND,
    category,
    message: DIAGNOSTIC_PREFIX + category + DIAGNOSTIC_SUFFIX,
  }
  return { state: { open: true, consecutive: state.consecutive }, diagnostic: record }
}
