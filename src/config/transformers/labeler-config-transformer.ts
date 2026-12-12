import { Result } from 'neverthrow';

import { type ConfigurationError } from '../../errors/index.js';
import type { LabelerConfig } from '../../labeler-types.js';
import { DEFAULT_LABELER_CONFIG } from '../../labeler-types.js';
import { collectUnknownKeys, validateObjectInput } from '../../utils/config-transformer-utils.js';
import {
  createFieldReader,
  parseCategoriesField,
  parseComplexityField,
  parseLabelsField,
  parseLanguageField,
  parseRiskField,
  parseRuntimeField,
  parseSizeField,
} from './labeler-config-parsers.js';

const KNOWN_KEYS = [...Object.keys(DEFAULT_LABELER_CONFIG), 'language', 'summary'];

interface LabelerConfigTransformResult {
  config: Partial<LabelerConfig>;
  warnings: string[];
}

export interface LabelerConfigValidationError extends ConfigurationError {
  warnings?: string[];
  dryRun?: boolean;
}

export function parseLabelerConfig(
  config: unknown,
): Result<LabelerConfigTransformResult, LabelerConfigValidationError> {
  return validateObjectInput(config, 'root').andThen(source => {
    const fields = createFieldReader();
    const runtime = parseRuntimeField(source['runtime'], fields);
    const summary = fields.record(source['summary'], 'summary');
    const title = fields.string(summary?.['title'], 'summary.title');
    const categoryLabeling = fields.record(source['categoryLabeling'], 'categoryLabeling');
    const categoryEnabled = fields.boolean(categoryLabeling?.['enabled'], 'categoryLabeling.enabled');
    const exclude = fields.record(source['exclude'], 'exclude');
    const additional = fields.strings(exclude?.['additional'], 'exclude.additional');
    const risk = parseRiskField(source['risk'], fields);
    const labels = parseLabelsField(source['labels'], fields);

    return Result.combine([
      parseLanguageField(source['language'], fields),
      parseSizeField(source['size'], fields),
      parseComplexityField(source['complexity'], fields),
      parseCategoriesField(source['categories'], fields),
    ])
      .map(([language, size, complexity, categories]) => ({
        config: {
          ...(language !== undefined && { language }),
          ...(title !== undefined && { summary: { title } }),
          size,
          complexity,
          ...(categories !== undefined && { categories }),
          ...(categoryEnabled !== undefined && { categoryLabeling: { enabled: categoryEnabled } }),
          ...(additional !== undefined && { exclude: { additional } }),
          risk,
          labels,
          runtime,
        },
        warnings: [...fields.warnings, ...collectUnknownKeys(source, KNOWN_KEYS)],
      }))
      .mapErr(error => ({ ...error, warnings: fields.warnings, dryRun: runtime.dry_run }));
  });
}
