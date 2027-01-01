import { createSpecParser, defaultSpecRules } from '@computerwwwizards/spec-by-example-parser';
import { createMarkdownItReader } from '@computerwwwizards/spec-by-example-readers/markdown-it';
import { expect, it } from 'vitest';
import draftSpec from './fixtures/free-shipping-draft.spec.md?raw';
import shippingRatesSpec from './fixtures/shipping-rates.spec.md?raw';
import { createPresets } from './presets.ts';

function createParser() {
  const read = createMarkdownItReader();
  const rules = defaultSpecRules();

  return createSpecParser({ rules, read });
}

it('offers three examples, Simple first', () => {
  const labels = createPresets().map(({ label }) => label);

  expect(labels).toEqual(['Simple', 'Complex', 'Empty']);
});

it('every example and the long fixture read with no unrecognized line', () => {
  const parse = createParser();
  const specs = [...createPresets(), { label: 'Shipping rates', specText: shippingRatesSpec }];
  const unrecognizedBySpec = specs.map(({ label, specText }) => [label, parse(specText).unrecognized]);
  const expected = specs.map(({ label }) => [label, []]);

  expect(unrecognizedBySpec).toEqual(expected);
});

it('the fixture with mistakes reports the three lines no rule reads', () => {
  const parse = createParser();
  const mistakes = [/lop/i, /the shipping cost is \{shipping\} dollars/, /Shipping cost of an empty order/];
  const texts = parse(draftSpec).unrecognized.map(({ text }) => text);
  const found = mistakes.map((mistake) => texts.some((text) => mistake.test(text)));

  expect(found).toEqual([true, true, true]);
});
