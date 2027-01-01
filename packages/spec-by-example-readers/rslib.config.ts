import { defineConfig } from '@rslib/core';

export default defineConfig({
  source: {
    entry: {
      'markdown-it-reader': './src/markdown-it-reader.ts',
      'pandoc-reader': './src/pandoc-reader.ts',
      'node-pandoc-reader': './src/node-pandoc-reader.ts',
      'gherkin-reader': './src/gherkin-reader.ts',
    },
  },
  lib: [
    {
      format: 'esm',
      syntax: 'es2022',
      dts: { bundle: true },
    },
  ],
  output: {
    target: 'web',
    // Only the Node entry imports them, and Node is where it runs.
    externals: ['node:fs', 'node:module'],
    cleanDistPath: true,
  },
});
