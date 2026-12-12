import type { CompleteConfig } from '../config-builder.js';
import type { DiffFile, PullRequestContext } from '../diff-strategy';
import type { LabelDecision } from '../directory-labeler/decision-engine';
import type { ComplexityMetrics, LabelDecisions, LabelerConfig } from '../labeler-types';
import type { AnalysisResult } from '../types/analysis.js';

export interface PullRequestRuntimeContext extends PullRequestContext {
  isDraft: boolean;
}

export interface InitializationArtifacts {
  token: string;
  prContext: PullRequestRuntimeContext;
  config: CompleteConfig;
  labelerConfig: LabelerConfig;
  skipDraft: boolean;
}

export interface AnalysisArtifacts {
  files: DiffFile[];
  analysis: AnalysisResult;
  hasViolations: boolean;
  complexityMetrics?: ComplexityMetrics | null;
  labelDecisions?: LabelDecisions;
  directoryDecisions?: LabelDecision[];
}
