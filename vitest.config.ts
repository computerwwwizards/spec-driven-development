import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      'packages/spec-glue',
      'packages/screenplay-storybook',
      'packages/spec-by-example-parser',
      'packages/spec-by-example-readers',
      'examples/spec-by-example-playground',
    ],
  },
});
