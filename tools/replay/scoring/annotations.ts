import { ONE, ZERO } from "../constants"
import {
  ANNOTATION_DEVIATION,
  ANNOTATION_FALSE_ALARM,
  type AnnotationCounts,
  type EvaluationInput,
  type MaybeAnnotationCounts,
  type ResultKey,
  type WindowResult,
} from "../evaluation"

export function annotationCountsOf(
  input: EvaluationInput,
  key: ResultKey,
  results: ReadonlyArray<WindowResult>,
): MaybeAnnotationCounts {
  const annotations = input.annotations
  if (!annotations) {
    return null
  }
  const counts: AnnotationCounts = { deviations: ZERO, falseAlarms: ZERO }
  for (const annotation of annotations) {
    const judged = results.some((result) => result.window === annotation.window)
    if (judged && annotation.model === key.model && annotation.maxPromptBytes === key.maxPromptBytes) {
      if (annotation.label === ANNOTATION_DEVIATION) {
        counts.deviations += ONE
      } else if (annotation.label === ANNOTATION_FALSE_ALARM) {
        counts.falseAlarms += ONE
      }
    }
  }
  return counts
}

export function unlabeledFindingsOf(
  input: EvaluationInput,
  key: ResultKey,
  results: ReadonlyArray<WindowResult>,
): number {
  const annotations = input.annotations
  if (!annotations) {
    return ZERO
  }
  let count = ZERO
  for (const result of results) {
    const labeled = annotations.some(
      (annotation) =>
        annotation.model === key.model &&
        annotation.maxPromptBytes === key.maxPromptBytes &&
        annotation.window === result.window,
    )
    if (result.outcome === "finding" && !labeled) {
      count += ONE
    }
  }
  return count
}
