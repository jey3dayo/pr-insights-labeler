import * as path from 'node:path';

import { err, ok, Result } from 'neverthrow';

import { logDebug } from '../actions-io.js';
import type { FileAnalysisError } from '../errors/index.js';
import { createFileAnalysisError, ensureError } from '../errors/index.js';
import { scanLocalFile } from './file-scanner.js';

export interface LineCountResult {
  lines: number;
  isCapped: boolean;
}

export async function getFileLineCount(
  filePath: string,
  maxLines?: number,
  workspaceRoot?: string,
): Promise<Result<LineCountResult, FileAnalysisError>> {
  logDebug(`Counting lines in file: ${filePath}`);

  const localPath = workspaceRoot ? path.resolve(workspaceRoot, filePath) : filePath;

  try {
    const scan = await scanLocalFile(localPath, { countLines: true, maxLines });
    logDebug(`Got line count from file scan: ${scan.newlineCount}`);
    return ok({ lines: scan.newlineCount, isCapped: scan.isCapped });
  } catch (error) {
    const message = ensureError(error).message;
    return err(createFileAnalysisError(filePath, `Failed to count lines: ${message}`));
  }
}
