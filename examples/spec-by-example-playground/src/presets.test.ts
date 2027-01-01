import type { SpecAst } from '@computerwwwizards/spec-by-example-parser';
import { describe, expect, it } from 'vitest';
import { createFormats, loadParser } from './formats.ts';
import { createPresets, type Preset } from './presets.ts';

function withoutUnrecognized({ unrecognized: _unrecognized, ...rest }: SpecAst) {
  return rest;
}

describe.each(createFormats())('in $label', (format) => {
  it('every example but the one with mistakes reads with no unrecognized line', async () => {
    const parse = await loadParser(format);
    const clean = createPresets().filter(({ id }) => id !== 'free-shipping-draft');
    const unrecognizedByExample = clean.map(({ label, specTexts }) => [label, parse(specTexts[format.id]).unrecognized]);
    const expected = clean.map(({ label }) => [label, []]);

    expect(unrecognizedByExample).toEqual(expected);
  });

  it('the example with mistakes reports lines no rule reads', async () => {
    const parse = await loadParser(format);
    const draft = createPresets().find(({ id }) => id === 'free-shipping-draft') as Preset;
    const { unrecognized } = parse(draft.specTexts[format.id]);

    expect(unrecognized).not.toEqual([]);
  });
});

it('every example gives the same AST in every format, apart from the line numbers of unrecognized lines', async () => {
  const formats = createFormats();
  const parses = await Promise.all(formats.map(loadParser));
  const presets = createPresets();
  const astsByExample = presets.map(({ label, specTexts }) => {
    const asts = formats.map(({ id }, index) => parses[index]?.(specTexts[id]));
    const comparable = asts.map((ast) => ast && withoutUnrecognized(ast));

    return [label, comparable];
  });
  const expected = astsByExample.map(([label, comparable]) => {
    const [markdownAst] = comparable as unknown[];
    const repeated = formats.map(() => markdownAst);

    return [label, repeated];
  });

  expect(astsByExample).toEqual(expected);
});

it('the example with mistakes makes the same three mistakes in every format', async () => {
  const formats = createFormats();
  const draft = createPresets().find(({ id }) => id === 'free-shipping-draft') as Preset;
  const mistakes = [/lop/i, /the shipping cost is \{shipping\} dollars/, /Shipping cost of an empty order/];
  const foundByFormat = await Promise.all(
    formats.map(async (format) => {
      const parse = await loadParser(format);
      const texts = parse(draft.specTexts[format.id]).unrecognized.map(({ text }) => text);
      const found = mistakes.map((mistake) => texts.some((text) => mistake.test(text)));

      return [format.id, found];
    }),
  );
  const expected = formats.map(({ id }) => [id, [true, true, true]]);

  expect(foundByFormat).toEqual(expected);
});
