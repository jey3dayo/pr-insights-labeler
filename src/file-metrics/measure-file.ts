import * as path from 'node:path';

import { err, ok, Result } from 'neverthrow';

import type { FileAnalysisError } from '../errors/index.js';
import { createFileAnalysisError, ensureError } from '../errors/index.js';
import { detectBinaryFromSample, hasBinaryExtension } from './binary-detector.js';
import { scanLocalFile } from './file-scanner.js';
import type { LineCountResult } from './line-counter.js';

export type LocalMeasurement = { isBinary: true } | ({ isBinary: false } & LineCountResult);

export async function measureLocalFile(
  filePath: string,
  maxLines?: number,
  workspaceRoot?: string,
): Promise<Result<LocalMeasurement, FileAnalysisError>> {
  if (hasBinaryExtension(filePath)) {
    return ok({ isBinary: true });
  }

  const localPath = workspaceRoot ? path.resolve(workspaceRoot, filePath) : filePath;

  try {
    const scan = await scanLocalFile(localPath, { countLines: true, maxLines });
    if (detectBinaryFromSample(scan.sample)) {
      return ok({ isBinary: true });
    }
    return ok({ isBinary: false, lines: scan.newlineCount, isCapped: scan.isCapped });
  } catch (error) {
    const message = ensureError(error).message;
    return err(createFileAnalysisError(filePath, `Failed to count lines: ${message}`));
  }
}
