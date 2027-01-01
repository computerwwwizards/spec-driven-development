import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { SpecReader } from '@computerwwwizards/spec-by-example-parser';
import { createPandocReader } from './pandoc-reader.ts';

/**
 * The Pandoc reader with `pandoc.wasm` taken from the installed pandoc-wasm.
 * The 62 MB file is read and compiled on the first read, not before.
 */
export function createNodePandocReader(): SpecReader {
  let read: SpecReader | undefined;

  return (specText) => {
    read ??= createInstalledPandocReader();

    return read(specText);
  };
}

function createInstalledPandocReader(): SpecReader {
  const require = createRequire(import.meta.url);
  const wasmPath = require.resolve('pandoc-wasm/pandoc.wasm');
  const wasmBytes = readFileSync(wasmPath);
  const pandocWasm = new WebAssembly.Module(wasmBytes);

  return createPandocReader({ pandocWasm });
}
