import * as path from 'node:path';

import { logDebug } from '../actions-io.js';
import { ensureError } from '../errors/index.js';
import { scanLocalFile } from './file-scanner.js';

const BINARY_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.gif',
  '.bmp',
  '.ico',
  '.webp',
  '.tiff',
  '.mp4',
  '.avi',
  '.mov',
  '.wmv',
  '.flv',
  '.webm',
  '.mkv',
  '.m4v',
  '.mp3',
  '.wav',
  '.flac',
  '.aac',
  '.ogg',
  '.wma',
  '.m4a',
  '.zip',
  '.tar',
  '.gz',
  '.bz2',
  '.xz',
  '.rar',
  '.7z',
  '.jar',
  '.exe',
  '.dll',
  '.so',
  '.dylib',
  '.bin',
  '.app',
  '.deb',
  '.rpm',
  '.ttf',
  '.otf',
  '.woff',
  '.woff2',
  '.eot',
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.pyc',
  '.pyo',
  '.class',
  '.o',
  '.a',
  '.lib',
  '.wasm',
  '.db',
  '.sqlite',
  '.sqlite3',
  '.DS_Store',
]);

export function hasBinaryExtension(filePath: string): boolean {
  return BINARY_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

export function detectBinaryFromSample(sample: Uint8Array): boolean {
  for (let i = 0; i < sample.length; i++) {
    if (sample[i] === 0) {
      return true;
    }
  }

  const checked = Math.min(sample.length, 512);
  let nonPrintable = 0;
  for (let i = 0; i < checked; i++) {
    const byte = sample[i];
    if (byte !== undefined && (byte < 32 || byte > 126) && byte !== 9 && byte !== 10 && byte !== 13) {
      nonPrintable++;
    }
  }

  return checked > 0 && nonPrintable / checked > 0.3;
}

export async function isBinaryFile(filePath: string, workspaceRoot?: string): Promise<boolean> {
  if (hasBinaryExtension(filePath)) {
    return true;
  }

  const localPath = workspaceRoot ? path.resolve(workspaceRoot, filePath) : filePath;

  try {
    const scan = await scanLocalFile(localPath, { countLines: false });
    return detectBinaryFromSample(scan.sample);
  } catch (error) {
    logDebug(`Could not read file for binary detection: ${ensureError(error).message}`);
    return false;
  }
}
