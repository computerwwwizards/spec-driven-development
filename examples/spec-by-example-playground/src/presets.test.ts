import type { SpecAst } from '@computerwwwizards/spec-by-example-parser';
import { describe, expect, it } from 'vitest';
import { createFixtures } from './fixtures/fixtures.ts';
import { createFormats, loadParser, transcode } from './formats.ts';
import { createPresets, type Preset } from './presets.ts';

function withoutUnrecognized({ unrecognized: _unrecognized, ...rest }: SpecAst) {
  return rest;
}

function findFixture(id: string): Preset {
  const found = createFixtures().find((fixture) => fixture.id === id);
  if (!found) throw new Error(`No fixture ${id}`);

  return found;
}

function cleanSpecs(): Preset[] {
  const presets = createPresets();
  const shippingRates = findFixture('shipping-rates');

  return [...presets, shippingRates];
}

it('offers three examples, Simple first', () => {
  const labels = createPresets().map(({ label }) => label);

  expect(labels).toEqual(['Simple', 'Complex', 'Empty']);
});

describe.each(createFormats())('in $label', (format) => {
  it('each example is the Markdown example as the writer writes it', async () => {
    const [markdownFormat] = createFormats();
    if (!markdownFormat) throw new Error('No Markdown format');
    const read = await markdownFormat.loadReader();
    const presets = createPresets();
    const written = presets.map(({ id, specTexts }) => [id, transcode(specTexts.markdown, { read, from: markdownFormat, to: format })]);
    const expected = presets.map(({ id, specTexts }) => [id, specTexts[format.id]]);

    expect(written).toEqual(expected);
  });

  it('every example and the long fixture read with no unrecognized line', async () => {
    const parse = await loadParser(format);
    const specs = cleanSpecs();
    const unrecognizedBySpec = specs.map(({ label, specTexts }) => [label, parse(specTexts[format.id]).unrecognized]);
    const expected = specs.map(({ label }) => [label, []]);

    expect(unrecognizedBySpec).toEqual(expected);
  });

  it('the fixture with mistakes reports lines no rule reads', async () => {
    const parse = await loadParser(format);
    const draft = findFixture('free-shipping-draft');
    const { unrecognized } = parse(draft.specTexts[format.id]);

    expect(unrecognized).not.toEqual([]);
  });
});

it('every example and fixture gives the same AST in every format, apart from the line numbers of unrecognized lines', async () => {
  const formats = createFormats();
  const parses = await Promise.all(formats.map(loadParser));
  const specs = [...createPresets(), ...createFixtures()];
  const astsBySpec = specs.map(({ label, specTexts }) => {
    const asts = formats.map(({ id }, index) => parses[index]?.(specTexts[id]));
    const comparable = asts.map((ast) => ast && withoutUnrecognized(ast));

    return [label, comparable];
  });
  const expected = specs.map(({ label, specTexts }) => {
    const markdownAst = parses[0]?.(specTexts.markdown);
    if (!markdownAst) throw new Error('No Markdown parse');
    const repeated = formats.map(() => withoutUnrecognized(markdownAst));

    return [label, repeated];
  });

  expect(astsBySpec).toEqual(expected);
});

it('the fixture with mistakes makes the same three mistakes in every format', async () => {
  const formats = createFormats();
  const draft = findFixture('free-shipping-draft');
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
