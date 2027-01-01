import type { SpecAst } from '@computerwwwizards/spec-by-example-parser';
import * as fc from 'fast-check';
import { beforeAll, describe, expect, it } from 'vitest';
import { createFormats, createParser, type FormatId, type SpecFormat, transcode } from './formats.ts';

type Loaded = { format: SpecFormat; switchTo: (specText: string, target: SpecFormat) => string; parse: (specText: string) => SpecAst };

const enum Runs {
  perDirection = 200,
  timeoutMilliseconds = 120_000,
}

async function loadFormats(): Promise<Record<FormatId, Loaded>> {
  const formats = createFormats();
  const loaded = await Promise.all(
    formats.map(async (format): Promise<[FormatId, Loaded]> => {
      const read = await format.loadReader();
      const parse = createParser(read);
      const switchTo = (specText: string, target: SpecFormat) => transcode(specText, { read, from: format, to: target });

      return [format.id, { format, switchTo, parse }];
    }),
  );

  return Object.fromEntries(loaded) as Record<FormatId, Loaded>;
}

/** Words a user may type, with the characters each format gives a meaning to. */
function wordArbitrary() {
  const plain = fc.constantFrom('the', 'customer', 'pays', 'order', 'ships', 'card', 'refund', 'day', 'store', 'credit');
  const tricky = fc.constantFrom('10', '1.5', 'true', 'null', 'yes', '~', '-', '#', '*', '_', '`', ':', "'", '&', '@', '%', '!', '>', '[x]', 'a:b', '#tag', '--', '=', '+', 'C++', 'e-mail', '50%', '(note)', 'x,y', '?', '<b>', '0x10');
  const literal = fc.constantFrom('"visa"', '"the card"', '"30"', '"a: b"');

  return fc.oneof({ weight: 6, arbitrary: plain }, { weight: 3, arbitrary: tricky }, { weight: 1, arbitrary: literal });
}

function sentenceArbitrary() {
  const words = fc.array(wordArbitrary(), { minLength: 1, maxLength: 6 });

  return words.map((chosen) => chosen.join(' '));
}

type Table = { kind: 'Loop' | 'Data'; name: string; columns: string[]; rows: string[][] };

function tableArbitrary() {
  const columns = fc.uniqueArray(fc.constantFrom('total', 'shipping', 'card', 'days', 'result'), { minLength: 1, maxLength: 3 });
  const cell = fc.constantFrom('0', '5', '49.99', 'visa', 'paid', 'yes', 'null', 'a b');

  return fc
    .record({ kind: fc.constantFrom<'Loop' | 'Data'>('Loop', 'Data'), name: fc.constantFrom('orders', 'cards', 'totals'), columns })
    .chain(({ kind, name, columns: chosen }) => {
      const row = fc.array(cell, { minLength: chosen.length, maxLength: chosen.length });
      const rows = fc.array(row, { minLength: 1, maxLength: 3 });

      return rows.map((tableRows): Table => ({ kind, name, columns: chosen, rows: tableRows }));
    });
}

type Block = { name: string; table: Table | undefined; ordered: boolean; steps: string[] };

function blockArbitrary(withTable: boolean) {
  const table = withTable ? fc.option(tableArbitrary(), { nil: undefined }) : fc.constant(undefined);

  return fc.record({
    name: sentenceArbitrary(),
    table,
    ordered: fc.boolean(),
    steps: fc.array(sentenceArbitrary(), { minLength: 1, maxLength: 3 }),
  });
}

function writeTable({ kind, name, columns, rows }: Table): string[] {
  const header = `| ${columns.join(' | ')} |`;
  const rule = `| ${columns.map(() => '---').join(' | ')} |`;
  const body = rows.map((cells) => `| ${cells.join(' | ')} |`);

  return [header, rule, ...body, '', `: ${kind}: ${name}`, ''];
}

function writeBlock({ name, table, ordered, steps }: Block): string[] {
  const tableLines = table ? writeTable(table) : [];
  const variable = table?.columns[0];
  const withVariable = variable ? steps.map((step, index) => (index === 0 ? `${step} {${variable}}` : step)) : steps;
  const stepLines = withVariable.map((step, index) => (ordered ? `${index + 1}. ${step}` : `* ${step}`));

  return [`### ${name}`, '', ...tableLines, ...stepLines, ''];
}

/**
 * A Markdown spec built from the shapes the readers share: title, description, concepts and scenarios.
 * Names are unique because YAML keys a scenario or a concept by its name, so a repeated name can only stay as a comment there.
 */
function markdownSpecArbitrary() {
  return fc
    .record({
      title: sentenceArbitrary(),
      description: fc.array(sentenceArbitrary(), { maxLength: 2 }),
      concepts: fc.uniqueArray(blockArbitrary(false), { maxLength: 2, selector: ({ name }) => name }),
      scenarios: fc.uniqueArray(blockArbitrary(true), { minLength: 1, maxLength: 3, selector: ({ name }) => name }),
    })
    .map(({ title, description, concepts, scenarios }) => {
      const descriptionLines = description.flatMap((paragraph) => [paragraph, '']);
      const conceptLines = concepts.length > 0 ? ['## Concepts', '', ...concepts.flatMap(writeBlock)] : [];
      const scenarioLines = ['## Scenarios', '', ...scenarios.flatMap(writeBlock)];
      const lines = [`# ${title}`, '', ...descriptionLines, ...conceptLines, ...scenarioLines];

      return `${lines.join('\n').trimEnd()}\n`;
    });
}

function withoutUnrecognized({ unrecognized: _unrecognized, ...rest }: SpecAst) {
  return rest;
}

describe('switching the format of generated specs', () => {
  let loaded: Record<FormatId, Loaded>;
  const targets: FormatId[] = ['yaml', 'asciidoc', 'gherkin', 'json', 'gauge'];

  beforeAll(async () => {
    loaded = await loadFormats();
  });

  it.each(targets)('a generated spec keeps its AST in %s, or keeps in comments the lines it cannot express, and comes back to Markdown with every line', async (to) => {
    const property = fc.property(markdownSpecArbitrary(), (written) => {
      const { markdown } = loaded;
      const target = loaded[to];
      const canonical = markdown.switchTo(written, markdown.format);
      const expected = markdown.parse(canonical);
      fc.pre(expected.unrecognized.length === 0);
      expect(markdown.parse(written)).toEqual(expected);
      const there = markdown.switchTo(canonical, target.format);
      const thereAst = target.parse(there);
      const back = target.switchTo(there, markdown.format);

      if (thereAst.unrecognized.length === 0) {
        expect(withoutUnrecognized(thereAst)).toEqual(withoutUnrecognized(expected));
        expect(back).toBe(canonical);
        return;
      }
      // A step left as a comment takes its number with it, so the steps after it are numbered anew.
      const withoutNumber = (text: string) => text.replace(/^(\s*)\d+\. /gm, '$1. ');
      const lines = withoutNumber(canonical).split('\n');
      const backText = withoutNumber(back);
      const kept = lines.filter((line) => backText.includes(line.trim()));
      expect(kept).toEqual(lines);
    });

    await fc.assert(property, { numRuns: Runs.perDirection });
  }, Runs.timeoutMilliseconds);

  it.each([
    ['yaml', 'asciidoc'],
    ['json', 'gauge'],
    ['gherkin', 'json'],
  ] as const)('%s and %s agree when a generated spec goes from one to the other', async (from, to) => {
    const property = fc.property(markdownSpecArbitrary(), (written) => {
      const { markdown } = loaded;
      const source = loaded[from];
      const target = loaded[to];
      const canonical = markdown.switchTo(written, markdown.format);
      const expected = markdown.parse(canonical);
      fc.pre(expected.unrecognized.length === 0);
      const inSource = markdown.switchTo(canonical, source.format);
      const inTarget = source.switchTo(inSource, target.format);
      const targetAst = target.parse(inTarget);
      fc.pre(source.parse(inSource).unrecognized.length === 0 && targetAst.unrecognized.length === 0);
      const backToSource = target.switchTo(inTarget, source.format);

      expect(withoutUnrecognized(targetAst)).toEqual(withoutUnrecognized(expected));
      expect(backToSource).toBe(inSource);
    });

    await fc.assert(property, { numRuns: Runs.perDirection });
  }, Runs.timeoutMilliseconds);
});
