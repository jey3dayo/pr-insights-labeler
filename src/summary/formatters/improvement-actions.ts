import type { Violations } from '../../errors/index.js';
import { t } from '../../i18n.js';
import { hasViolations } from './violations.js';

const EXCLUDE_CONFIG_EXAMPLE = [
  '```yaml',
  '- uses: jey3dayo/pr-insights-labeler@v2',
  '  with:',
  '    github_token: ${{ secrets.GITHUB_TOKEN }}',
  '    additional_exclude_patterns: |',
  '      **/*.generated.ts',
  '      **/__generated__/**',
  '      coverage/**',
  '```',
].join('\n');

function formatExcludeConfigSection(): string {
  let output = '<details>\n';
  output += `<summary>⚙️ ${t('summary', 'improvementActions.excludeConfig.title')}</summary>\n\n`;
  output += `${t('summary', 'improvementActions.excludeConfig.intro')}\n\n`;
  output += `${EXCLUDE_CONFIG_EXAMPLE}\n\n`;
  output += `${t('summary', 'improvementActions.excludeConfig.note')}\n\n`;
  return output + '</details>\n\n';
}

export function formatImprovementActions(violations: Violations): string {
  if (!hasViolations(violations)) {
    return '';
  }

  const fileLimitExceeded = violations.exceedsFileLines.length > 0 || violations.largeFiles.length > 0;
  let output = `### 💡 ${t('summary', 'improvementActions.title')}\n\n`;
  if (fileLimitExceeded) {
    output += `- ${t('summary', 'improvementActions.file')}\n`;
  }
  if (violations.exceedsAdditions || violations.exceedsFileCount) {
    output += `- ${t('summary', 'improvementActions.pr')}\n`;
  }
  output += '\n';

  if (fileLimitExceeded) {
    output += formatExcludeConfigSection();
  }
  return output;
}
