/* c8 ignore start */

import type { FileMetrics } from './types/analysis.js';

export type {
  CategoryConfig,
  CategoryLabelingConfig,
  ExcludeConfig,
  LabelerConfig,
  LabelPolicyConfig,
  RuntimeConfig,
  SizeConfig,
} from './types/config.js';

export type { FileMetrics };

export interface PRMetrics {
  totalAdditions: number;
  excludedAdditions: number;
  files: FileMetrics[];
  filesForClassification: string[];
}

export interface LabelDecisions {
  labelsToAdd: string[];
  labelsToRemove: string[];
  labelsToRemoveByName?: readonly string[];
  reasoning: LabelReasoning[];
}

export interface LabelReasoning {
  label: string;
  reason: string;
  category: 'size' | 'category' | 'risk' | 'violation';
  matchedFiles?: string[];
}

export interface LabelUpdate {
  added: string[];
  removed: string[];
  skipped: string[];
  apiCalls: number;
}

export { DEFAULT_LABELER_CONFIG } from './configs/index.js';

/* c8 ignore end */
