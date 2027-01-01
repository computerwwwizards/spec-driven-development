import { defineConfig } from '@rslib/core';

export default defineConfig({
  source: {
    entry: {
      'asciidoc-reader': './src/asciidoc-reader.ts',
      'markdown-it-reader': './src/markdown-it-reader.ts',
      'pandoc-reader': './src/pandoc-reader.ts',
      'node-pandoc-reader': './src/node-pandoc-reader.ts',
      'yaml-reader': './src/yaml-reader.ts',
      'gherkin-reader': './src/gherkin-reader.ts',
      'json-reader': './src/json-reader.ts',
      'gauge-reader': './src/gauge-reader.ts',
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
