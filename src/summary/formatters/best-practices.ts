import type { Violations } from '../../errors/index.js';
import { t } from '../../i18n.js';
import type { Metrics } from '../../types/analysis.js';

export function formatBestPractices(violations: Violations, metrics?: Metrics): string {
  void metrics;
  const notes: string[] = [];
  if (violations.largeFiles.length > 0 || violations.exceedsFileLines.length > 0) {
    notes.push(t('summary', 'bestPractices.file'), t('summary', 'bestPractices.generated'));
  }
  if (violations.exceedsAdditions) {
    notes.push(t('summary', 'bestPractices.additions'));
  }
  if (violations.exceedsFileCount) {
    notes.push(t('summary', 'bestPractices.fileCount'));
  }
  if (violations.exceedsAdditions || violations.exceedsFileCount) {
    notes.push(t('summary', 'bestPractices.review'));
  }
  if (notes.length === 0) {
    return '';
  }

  const title = t('summary', 'bestPractices.title');
  return `<details>\n<summary>📚 ${title}</summary>\n\n${notes.map(note => `- ${note}`).join('\n')}\n\n</details>\n\n`;
}
