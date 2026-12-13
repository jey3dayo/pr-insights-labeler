import { err, ok, type Result } from 'neverthrow';

import { formatWarningI18n } from '../../actions-io.js';
import { type ConfigurationError, createConfigurationError } from '../../errors/index.js';
import type { LabelerConfig } from '../../labeler-types.js';
import { DEFAULT_LABELER_CONFIG } from '../../labeler-types.js';
import { validateNumericThreshold } from '../../utils/config-transformer-utils.js';
import { validateMinimatchPattern } from '../../utils/pattern-validator.js';
import { isBoolean, isNumber, isRecord, isString, isStringArray } from '../../utils/type-guards.js';

const defaults = DEFAULT_LABELER_CONFIG;

interface FieldReader {
  warnings: string[];
  read<T>(value: unknown, field: string, expected: string, check: (value: unknown) => value is T): T | undefined;
  record(value: unknown, field: string): Record<string, unknown> | undefined;
  boolean(value: unknown, field: string): boolean | undefined;
  string(value: unknown, field: string): string | undefined;
  strings(value: unknown, field: string): string[] | undefined;
  number(value: unknown, field: string): number | undefined;
  array(value: unknown, field: string): unknown[] | undefined;
}

export function createFieldReader(): FieldReader {
  const warnings: string[] = [];
  const read: FieldReader['read'] = (value, field, expected, check) => {
    if (check(value)) {
      return value;
    }
    if (value !== undefined) {
      const key = field === 'runtime.dry_run' ? 'invalidDryRunType' : 'invalidConfigFieldType';
      warnings.push(formatWarningI18n(`initialization.${key}`, { field, expected }));
    }
    return undefined;
  };

  return {
    warnings,
    read,
    record: (value: unknown, field: string) => read(value, field, 'object', isRecord),
    boolean: (value: unknown, field: string) => read(value, field, 'boolean', isBoolean),
    string: (value: unknown, field: string) => read(value, field, 'string', isString),
    strings: (value: unknown, field: string) => read(value, field, 'array of strings', isStringArray),
    number: (value: unknown, field: string) => read(value, field, 'number', isNumber),
    array: (value: unknown, field: string) =>
      read(value, field, 'array', (candidate): candidate is unknown[] => Array.isArray(candidate)),
  };
}

function parseThresholds<K extends string>(
  raw: unknown,
  path: string,
  fallback: Record<K, number>,
  orderedKeys: readonly K[],
  fields: FieldReader,
): Result<Record<K, number>, ConfigurationError> {
  const thresholds = fields.record(raw, path);
  if (!thresholds) {
    return ok(fallback);
  }

  const defaultedKeys = new Set<K>();
  const resolved = { ...fallback };
  for (const key of orderedKeys) {
    const field = `${path}.${key}`;
    const rawThreshold = thresholds[key];
    const threshold = fields.number(rawThreshold, field);
    if (threshold === undefined) {
      if (rawThreshold !== undefined) {
        defaultedKeys.add(key);
      }
      continue;
    }
    const validated = validateNumericThreshold(threshold, field, 0, Number.MAX_SAFE_INTEGER, { integerOnly: true });
    if (validated.isErr()) {
      return err(validated.error);
    }
    resolved[key] = validated.value;
  }

  return enforceThresholdOrder(path, fallback, orderedKeys, resolved, defaultedKeys, fields);
}

function enforceThresholdOrder<K extends string>(
  path: string,
  fallback: Record<K, number>,
  orderedKeys: readonly K[],
  resolved: Record<K, number>,
  defaultedKeys: Set<K>,
  fields: FieldReader,
): Result<Record<K, number>, ConfigurationError> {
  let index = 1;
  while (index < orderedKeys.length) {
    const smaller = orderedKeys[index - 1];
    const larger = orderedKeys[index];
    if (smaller === undefined || larger === undefined || resolved[smaller] < resolved[larger]) {
      index++;
      continue;
    }

    if (!defaultedKeys.has(smaller) && !defaultedKeys.has(larger)) {
      const message = `${path}.${smaller} (${resolved[smaller]}) must be less than ${larger} (${resolved[larger]})`;
      return err(createConfigurationError(path, { [smaller]: resolved[smaller], [larger]: resolved[larger] }, message));
    }

    const conflictingKey = defaultedKeys.has(smaller) ? larger : smaller;
    resolved[conflictingKey] = fallback[conflictingKey];
    defaultedKeys.add(conflictingKey);
    fields.warnings.push(
      formatWarningI18n('initialization.configThresholdOrderFallback', { field: `${path}.${conflictingKey}` }),
    );
    index = Math.max(1, index - 1);
  }

  return ok(resolved);
}

export function parseLanguageField(raw: unknown, fields: FieldReader): Result<string | undefined, ConfigurationError> {
  const language = fields.string(raw, 'language');
  if (language === undefined || /^(?:en|ja)(?:[-_].+)?$/i.test(language)) {
    return ok(language);
  }

  return err(
    createConfigurationError(
      'language',
      language,
      "language must start with 'en' or 'ja' (e.g., 'en', 'en-US', 'ja', 'ja-JP')",
    ),
  );
}

export function parseSizeField(raw: unknown, fields: FieldReader): Result<LabelerConfig['size'], ConfigurationError> {
  const size = fields.record(raw, 'size');
  const enabled = fields.boolean(size?.['enabled'], 'size.enabled') ?? defaults.size.enabled;
  return parseThresholds(
    size?.['thresholds'],
    'size.thresholds',
    defaults.size.thresholds,
    ['small', 'medium', 'large', 'xlarge'],
    fields,
  ).map(thresholds => ({ enabled, thresholds }));
}

export function parseCategoriesField(
  raw: unknown,
  fields: FieldReader,
): Result<LabelerConfig['categories'] | undefined, ConfigurationError> {
  const categories = fields.array(raw, 'categories');
  if (!categories) {
    return ok(undefined);
  }

  const parsed: LabelerConfig['categories'] = [];
  for (const [index, rawCategory] of categories.entries()) {
    const path = `categories[${index}]`;
    const category = fields.record(rawCategory, path);
    if (!category) {
      continue;
    }

    const parsedCategory = parseCategory(category, path, fields);
    if (parsedCategory.isErr()) {
      return err(parsedCategory.error);
    }
    if (parsedCategory.value !== undefined) {
      parsed.push(parsedCategory.value);
    }
  }

  return ok(parsed.length > 0 || categories.length === 0 ? parsed : undefined);
}

function parseCategory(
  category: Record<string, unknown>,
  path: string,
  fields: FieldReader,
): Result<LabelerConfig['categories'][number] | undefined, ConfigurationError> {
  const label = fields.string(category['label'] ?? null, `${path}.label`);
  const rawPatterns = fields.array(category['patterns'] ?? null, `${path}.patterns`);
  const displayName = fields.record(category['display_name'], `${path}.display_name`);
  const en = fields.string(displayName?.['en'], `${path}.display_name.en`);
  const ja = fields.string(displayName?.['ja'], `${path}.display_name.ja`);
  const exclude = fields.strings(category['exclude'], `${path}.exclude`);

  const patterns = parseCategoryPatterns(rawPatterns ?? [], path, fields);
  if (patterns.isErr()) {
    return err(patterns.error);
  }

  if (label === undefined || rawPatterns === undefined || (patterns.value.length === 0 && rawPatterns.length > 0)) {
    return ok(undefined);
  }

  return ok({
    label,
    patterns: patterns.value,
    ...(exclude !== undefined && { exclude: [...exclude] }),
    ...((en !== undefined || ja !== undefined) && {
      display_name: { ...(en !== undefined && { en }), ...(ja !== undefined && { ja }) },
    }),
  });
}

function parseCategoryPatterns(
  rawPatterns: unknown[],
  path: string,
  fields: FieldReader,
): Result<string[], ConfigurationError> {
  const patterns: string[] = [];
  for (const [patternIndex, rawPattern] of rawPatterns.entries()) {
    const field = `${path}.patterns[${patternIndex}]`;
    const pattern = fields.string(rawPattern, field);
    if (pattern === undefined) {
      continue;
    }
    const validated = validateMinimatchPattern(pattern);
    if (validated.isErr()) {
      const { reason, details } = validated.error;
      return err(
        createConfigurationError(
          field,
          pattern,
          `Invalid minimatch pattern: ${reason}${details ? ` - ${details}` : ''}`,
        ),
      );
    }
    patterns.push(validated.value);
  }
  return ok(patterns);
}

export function parseRiskField(raw: unknown, fields: FieldReader): LabelerConfig['risk'] {
  const risk = fields.record(raw, 'risk');
  if (raw !== undefined && risk === undefined) {
    return defaults.risk;
  }
  const coverage = fields.number(risk?.['coverage_threshold'], 'risk.coverage_threshold');
  const rawUseCi = risk?.['use_ci_status'];
  const useCi = fields.boolean(rawUseCi, 'risk.use_ci_status') ?? defaults.risk.use_ci_status;
  return {
    enabled: fields.boolean(risk?.['enabled'], 'risk.enabled') ?? defaults.risk.enabled,
    high_if_no_tests_for_core:
      fields.boolean(risk?.['high_if_no_tests_for_core'], 'risk.high_if_no_tests_for_core') ??
      defaults.risk.high_if_no_tests_for_core,
    core_paths: fields.strings(risk?.['core_paths'], 'risk.core_paths') ?? defaults.risk.core_paths,
    config_files: fields.strings(risk?.['config_files'], 'risk.config_files') ?? defaults.risk.config_files,
    ...(coverage !== undefined && { coverage_threshold: coverage }),
    ...(rawUseCi !== undefined && useCi !== undefined && { use_ci_status: useCi }),
  };
}

function parseNamespacePolicies(raw: unknown, fields: FieldReader): LabelerConfig['labels']['namespace_policies'] {
  const policies = fields.record(raw, 'labels.namespace_policies');
  if (!policies) {
    return defaults.labels.namespace_policies;
  }

  const parsed = Object.entries(policies).flatMap(([namespace, value]) => {
    const policy = fields.read(
      value,
      `labels.namespace_policies.${namespace}`,
      '"replace" or "additive"',
      (candidate): candidate is 'replace' | 'additive' => candidate === 'replace' || candidate === 'additive',
    );
    const fallback = Object.hasOwn(defaults.labels.namespace_policies, namespace)
      ? defaults.labels.namespace_policies[namespace]
      : undefined;
    const resolved = policy ?? fallback;
    return resolved === undefined ? [] : [[namespace, resolved] as const];
  });
  return Object.fromEntries(parsed);
}

export function parseLabelsField(raw: unknown, fields: FieldReader): LabelerConfig['labels'] {
  const labels = fields.record(raw, 'labels');
  return {
    create_missing:
      fields.boolean(labels?.['create_missing'], 'labels.create_missing') ?? defaults.labels.create_missing,
    namespace_policies: parseNamespacePolicies(labels?.['namespace_policies'], fields),
  };
}

export function parseRuntimeField(raw: unknown, fields: FieldReader): LabelerConfig['runtime'] {
  const runtime = fields.record(raw, 'runtime');
  const rawDryRun = runtime?.['dry_run'];
  const dryRun = fields.boolean(rawDryRun, 'runtime.dry_run');
  return {
    dry_run: rawDryRun === undefined ? defaults.runtime.dry_run : (dryRun ?? true),
    fail_on_error:
      fields.boolean(runtime?.['fail_on_error'], 'runtime.fail_on_error') ?? defaults.runtime.fail_on_error,
  };
}
