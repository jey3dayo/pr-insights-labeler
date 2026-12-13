import { createReadStream } from 'node:fs';

export const BINARY_SAMPLE_BYTES = 8192;

export interface FileScanOptions {
  countLines: boolean;
  maxLines?: number | undefined;
}

export interface FileScanResult {
  sample: Buffer;
  newlineCount: number;
  isCapped: boolean;
}

const NEWLINE_BYTE = 0x0a;

function countChunkNewlines(
  buffer: Buffer,
  newlineCount: number,
  options: FileScanOptions,
): Pick<FileScanResult, 'newlineCount' | 'isCapped'> {
  for (let i = 0; i < buffer.length; i++) {
    if (buffer[i] !== NEWLINE_BYTE) {
      continue;
    }
    newlineCount++;
    if (options.maxLines !== undefined && newlineCount > options.maxLines) {
      return { newlineCount, isCapped: true };
    }
  }
  return { newlineCount, isCapped: false };
}

export async function scanLocalFile(localPath: string, options: FileScanOptions): Promise<FileScanResult> {
  const stream = createReadStream(localPath);
  const sampleChunks: Buffer[] = [];
  let sampleBytes = 0;
  let lines = { newlineCount: 0, isCapped: false };

  for await (const chunk of stream) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);

    if (sampleBytes < BINARY_SAMPLE_BYTES) {
      const take = Math.min(buffer.length, BINARY_SAMPLE_BYTES - sampleBytes);
      sampleChunks.push(buffer.subarray(0, take));
      sampleBytes += take;
    }

    if (options.countLines && !lines.isCapped) {
      lines = countChunkNewlines(buffer, lines.newlineCount, options);
    }

    const linesSettled = !options.countLines || lines.isCapped;
    if (sampleBytes >= BINARY_SAMPLE_BYTES && linesSettled) {
      break;
    }
  }

  return {
    sample: Buffer.concat(sampleChunks, sampleBytes),
    newlineCount: lines.isCapped && options.maxLines !== undefined ? options.maxLines : lines.newlineCount,
    isCapped: lines.isCapped,
  };
}
