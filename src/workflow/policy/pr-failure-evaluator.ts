import type { FailureEvaluationInput, GateFailure } from '../../failure-evaluator.js';
import { evaluateFailureConditions } from '../../failure-evaluator.js';

export function evaluatePRFailures(input: FailureEvaluationInput): GateFailure[] {
  return evaluateFailureConditions(input);
}

export type { FailureEvaluationInput };
