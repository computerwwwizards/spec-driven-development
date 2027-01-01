import { createSpecParser, defaultSpecRules } from '@computerwwwizards/spec-by-example-parser';
import { createMarkdownItReader } from '@computerwwwizards/spec-by-example-readers/markdown-it';
import { expect, it } from 'vitest';
import { createPresets } from './presets.ts';

it('every example but the one with mistakes reads with no unrecognized line', () => {
  const read = createMarkdownItReader();
  const rules = defaultSpecRules();
  const parse = createSpecParser({ rules, read });
  const clean = createPresets().filter(({ id }) => id !== 'free-shipping-draft');
  const unrecognizedByExample = clean.map(({ label, specText }) => [label, parse(specText).unrecognized]);
  const expected = clean.map(({ label }) => [label, []]);

  expect(unrecognizedByExample).toEqual(expected);
});
