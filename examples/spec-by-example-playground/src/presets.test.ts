import type { SpecAst } from '@computerwwwizards/spec-by-example-parser';
import { describe, expect, it } from 'vitest';
import { createFormats, type FormatId, loadParser } from './formats.ts';
import { createPresets, type Preset } from './presets.ts';

function withoutUnrecognized({ unrecognized: _unrecognized, ...rest }: SpecAst) {
  return rest;
}

/** Gherkin and Gauge have no concepts, so their examples keep the concepts as comments. */
function hasConcepts(formatId: FormatId): boolean {
  return formatId !== 'gherkin' && formatId !== 'gauge';
}

/** The lines of the Markdown example's concepts, as a format without concepts shows them behind its comment mark. */
function conceptLines(markdown: string): string[] {
  const lines = markdown.split('\n');
  const start = lines.indexOf('## Concepts');
  const end = lines.indexOf('## Scenarios');
  const section = start === -1 ? [] : lines.slice(start, end);

  return section.filter((line) => line.trim() !== '');
}

function withoutCommentMark(text: string): string {
  return text.replace(/^\s*(# |> )/, '');
}

describe.each(createFormats())('in $label', (format) => {
  it('every example but the one with mistakes reads with no unrecognized line, but for its concepts in a format without concepts', async () => {
    const parse = await loadParser(format);
    const clean = createPresets().filter(({ id }) => id !== 'free-shipping-draft');
    const unrecognizedByExample = clean.map(({ label, specTexts }) => {
      const texts = parse(specTexts[format.id]).unrecognized.map(({ text }) => withoutCommentMark(text));

      return [label, texts];
    });
    const expected = clean.map(({ label, specTexts }) => [label, hasConcepts(format.id) ? [] : conceptLines(specTexts.markdown)]);

    expect(unrecognizedByExample).toEqual(expected);
  });

  it('the example with mistakes reports lines no rule reads', async () => {
    const parse = await loadParser(format);
    const draft = createPresets().find(({ id }) => id === 'free-shipping-draft') as Preset;
    const { unrecognized } = parse(draft.specTexts[format.id]);

    expect(unrecognized).not.toEqual([]);
  });
});

it('every example gives the same AST in every format, apart from the line numbers of unrecognized lines and the concepts a format without concepts leaves out', async () => {
  const formats = createFormats();
  const parses = await Promise.all(formats.map(loadParser));
  const presets = createPresets();
  const astsByExample = presets.map(({ label, specTexts }) => {
    const asts = formats.map(({ id }, index) => parses[index]?.(specTexts[id]));
    const comparable = asts.map((ast) => ast && withoutUnrecognized(ast));

    return [label, comparable];
  });
  const expected = astsByExample.map(([label, comparable]) => {
    const [markdownAst] = comparable as ReturnType<typeof withoutUnrecognized>[];
    const repeated = formats.map(({ id }) => (hasConcepts(id) ? markdownAst : markdownAst && { ...markdownAst, concepts: [] }));

    return [label, repeated];
  });

  expect(astsByExample).toEqual(expected);
});

it('the example with mistakes makes the same three mistakes in every format', async () => {
  const formats = createFormats();
  const draft = createPresets().find(({ id }) => id === 'free-shipping-draft') as Preset;
  const mistakes = [/lop|exmples/i, /the shipping cost is (\{shipping\}|<shipping>) dollars/, /Shipping cost of an empty order/];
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
