import { createMarkdownItReader } from '@computerwwwizards/spec-by-example-readers/markdown-it';
import { expect, it } from 'vitest';
import { createPresets } from './presets.ts';
import { createRuleParser, defaultRuleSpecs } from './rule-specs.ts';

it('every example but the one with mistakes reads with no unrecognized line', () => {
  const read = createMarkdownItReader();
  const ruleSpecs = defaultRuleSpecs();
  const parse = createRuleParser({ ruleSpecs, read });
  const clean = createPresets().filter(({ id }) => id !== 'free-shipping-draft');
  const unrecognizedByExample = clean.map(({ label, specText }) => [label, parse(specText).ast.unrecognized]);
  const expected = clean.map(({ label }) => [label, []]);

  expect(unrecognizedByExample).toEqual(expected);
});
