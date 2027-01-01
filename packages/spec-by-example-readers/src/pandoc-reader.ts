import type { SpecReader } from '@computerwwwizards/spec-by-example-parser';

export type PandocReaderOptions = {
  pandocWasm: WebAssembly.Module;
};

export function createPandocReader(_options: PandocReaderOptions): SpecReader {
  throw new Error('not implemented');
}
