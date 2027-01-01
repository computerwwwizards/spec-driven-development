import type { SpecAst, StepBlock } from '@computerwwwizards/spec-by-example-parser';
import { describe, expect, it } from 'vitest';
import { createFixtures } from './fixtures/fixtures.ts';
import { createFormats, type FormatId, loadParser, transcode } from './formats.ts';
import { createPresets, type Preset } from './presets.ts';

function withoutUnrecognized({ unrecognized: _unrecognized, ...rest }: SpecAst) {
  return rest;
}

/** Gherkin and Gauge have no concepts and no steps at once, so their examples keep those parts as comments. */
function holdsEveryShape(formatId: FormatId): boolean {
  return formatId !== 'gherkin' && formatId !== 'gauge';
}

function withoutStepsAtOnce(block: StepBlock): StepBlock {
  const steps = block.steps.map(({ substeps, ...step }) => {
    if (!substeps || substeps.mode === 'concurrent') return step;
    const kept = withoutStepsAtOnce(substeps);

    return { ...step, substeps: kept };
  });

  return { ...block, steps };
}

/** The AST a format without concepts and steps at once can give for a spec. */
function heldByEveryFormat(ast: SpecAst): SpecAst {
  const scenarios = ast.scenarios.map((scenario) => {
    const body = withoutStepsAtOnce(scenario.body);

    return { ...scenario, body };
  });

  return { ...ast, concepts: [], scenarios };
}

/** The Markdown lines of the concepts and of the steps at once, as a format without them shows them behind its comment mark. */
function linesOnlySomeFormatsHold(markdown: string): string[] {
  const lines = markdown.split('\n');
  const start = lines.indexOf('## Concepts');
  const end = lines.indexOf('## Scenarios');
  const concepts = start === -1 ? [] : lines.slice(start, end).filter((line) => line.trim() !== '');
  const stepsAtOnce = lines.filter((line) => /^\s*\* /.test(line)).map((line) => line.trim());

  return [...concepts, ...stepsAtOnce];
}

function withoutCommentMark(text: string): string {
  return text.replace(/^\s*(# |> )/, '');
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

  it('every example and the long fixture read with no unrecognized line, but for the parts a format without concepts and steps at once keeps as comments', async () => {
    const parse = await loadParser(format);
    const specs = cleanSpecs();
    const unrecognizedBySpec = specs.map(({ label, specTexts }) => {
      const texts = parse(specTexts[format.id]).unrecognized.map(({ text }) => withoutCommentMark(text));

      return [label, texts];
    });
    const expected = specs.map(({ label, specTexts }) => [label, holdsEveryShape(format.id) ? [] : linesOnlySomeFormatsHold(specTexts.markdown)]);

    expect(unrecognizedBySpec).toEqual(expected);
  });

  it('the fixture with mistakes reports lines no rule reads', async () => {
    const parse = await loadParser(format);
    const draft = findFixture('free-shipping-draft');
    const { unrecognized } = parse(draft.specTexts[format.id]);

    expect(unrecognized).not.toEqual([]);
  });
});

it('every example and fixture gives the same AST in every format, apart from the line numbers of unrecognized lines and what a format without concepts and steps at once cannot hold', async () => {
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
    const held = heldByEveryFormat(markdownAst);
    const repeated = formats.map(({ id }) => withoutUnrecognized(holdsEveryShape(id) ? markdownAst : held));

    return [label, repeated];
  });

  expect(astsBySpec).toEqual(expected);
});

it('the fixture with mistakes makes the same three mistakes in every format', async () => {
  const formats = createFormats();
  const draft = findFixture('free-shipping-draft');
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
