import { readFileSync } from 'node:fs';
import {
  createSpecParser,
  defaultSpecRules,
  type SpecAst,
  type SpecRule,
} from '@computerwwwizards/spec-by-example-parser';
import { createMarkdownItReader } from '@computerwwwizards/spec-by-example-readers/markdown-it';
import { createNodePandocReader } from '@computerwwwizards/spec-by-example-readers/pandoc/node';
import { expect, it } from 'vitest';
import { createPresets } from '../presets.ts';

type Case = { name: string; specText: string; rules: SpecRule[] };

type Difference = { name: string; ast: string[]; unrecognized: string[] };

/**
 * Runs the markdown-it reader and the Pandoc reader over the same specs with
 * the same rules, and lists every place where the AST or `unrecognized`
 * differs. Run `pnpm compare:readers` to print the report.
 */
it('the Pandoc reader and the markdown-it reader give the same AST and the same unrecognized lines', () => {
  const readMarkdownIt = createMarkdownItReader();
  const readPandoc = createNodePandocReader();
  const cases = collectCases();
  const differences: Difference[] = [];

  for (const { name, specText, rules } of cases) {
    const parseMarkdownIt = createSpecParser({ rules, read: readMarkdownIt });
    const parsePandoc = createSpecParser({ rules, read: readPandoc });
    const markdownIt = parseMarkdownIt(specText);
    const pandoc = parsePandoc(specText);
    const markdownItAst = withoutUnrecognized(markdownIt);
    const pandocAst = withoutUnrecognized(pandoc);
    const astDifferences = diffJson(markdownItAst, pandocAst, 'ast');
    const unrecognizedDifferences = diffUnrecognized(markdownIt, pandoc);

    differences.push({ name, ast: astDifferences, unrecognized: unrecognizedDifferences });
  }

  const report = differences.map(formatDifference).join('\n');
  console.info(`markdown-it reader vs Pandoc reader\n${report}`);
  const differing = differences.filter(({ ast, unrecognized }) => ast.length + unrecognized.length > 0);
  const differingNames = differing.map(({ name }) => name);

  expect(differingNames).toEqual([]);
}, 60_000);

function collectCases(): Case[] {
  const presets = createPresets();
  const presetCases = presets.map(({ fileName, specText, rules }) => ({ name: fileName, specText, rules }));
  const shippingRules = presets.find(({ id }) => id === 'free-shipping')?.rules ?? [];
  const fixtureNames = ['free-shipping.spec.md', 'free-shipping-draft.spec.md'];
  const fixtureCases = fixtureNames.map((fileName) => {
    const fixtureUrl = new URL(`../../../../packages/spec-by-example-readers/src/fixtures/${fileName}`, import.meta.url);
    const specText = readFileSync(fixtureUrl, 'utf8');

    return { name: `fixture ${fileName}`, specText, rules: shippingRules };
  });
  const packageSpecUrl = new URL('../../../../packages/spec-by-example-readers/src/parse-spec.spec.md', import.meta.url);
  const packageSpec = readFileSync(packageSpecUrl, 'utf8');
  const defaultRules = defaultSpecRules();
  const packageCase = { name: 'package parse-spec.spec.md', specText: packageSpec, rules: defaultRules };
  const probeCases = createProbes().map(([name, specText]) => ({ name: `probe: ${name}`, specText, rules: defaultRules }));

  return [...presetCases, ...fixtureCases, packageCase, ...probeCases];
}

/**
 * Small specs aimed at the places where Pandoc keeps less than the source
 * says: without reading the source back, the Pandoc reader differs on dash
 * bullets, short rows, `{_x_}`, escapes and runs of spaces.
 */
function createProbes(): [name: string, specText: string][] {
  const scenarioOf = (body: string) => `# Probe\n\n## Scenarios\n\n### One\n\n${body}\n`;

  return [
    ['dash bullets', scenarioOf('1. a step\n   - a dash sub-step\n   - another')],
    ['star bullets', scenarioOf('1. a step\n   * a star sub-step')],
    ['short table row', scenarioOf('| a | b |\n| - | - |\n| 1 |\n| 2 | 3 |\n\n: Loop: rows\n\n1. uses {a} and {b}')],
    ['braces around a variable', scenarioOf('1. the id is {_id_}')],
    ['escaped punctuation', scenarioOf('1. the text is \\{not_a_variable\\}')],
    ['entity', scenarioOf('1. salt &amp; pepper')],
    ['emphasis and code', scenarioOf('1. the *total* is `50` dollars')],
    ['closing parenthesis list', scenarioOf('1) a step')],
    ['heading that skips a level', '# Probe\n\n#### Too deep\n\n1. a step\n'],
    ['setext title', 'Probe\n=====\n\n## Scenarios\n\n### One\n\n1. a step\n'],
    ['paragraph right before a list', scenarioOf('A note.\n1. a step')],
    ['spaces inside a literal', scenarioOf('1. the cell reads "5        "')],
    ['emoji before a variable', scenarioOf('1. 🚚 ships in {days} days\n2. the note says "{_x_}"')],
    ['table without outer pipes', scenarioOf('a | b\n- | -\n1 | 2\n\n: Loop: rows\n\n1. uses {a} and {b}')],
    ['hard line break', scenarioOf('1. a step  \n   on two lines')],
    ['tab inside a step', scenarioOf('1. a\tstep')],
  ];
}

function withoutUnrecognized({ unrecognized: _unrecognized, ...rest }: SpecAst): Omit<SpecAst, 'unrecognized'> {
  return rest;
}

function diffUnrecognized(markdownIt: SpecAst, pandoc: SpecAst): string[] {
  const markdownItLines = markdownIt.unrecognized.map(({ line }) => line);
  const pandocLines = pandoc.unrecognized.map(({ line }) => line);
  const onlyMarkdownIt = markdownIt.unrecognized.filter(({ line }) => !pandocLines.includes(line));
  const onlyPandoc = pandoc.unrecognized.filter(({ line }) => !markdownItLines.includes(line));
  const markdownItNotes = onlyMarkdownIt.map(({ line, text }) => `line ${line} unrecognized only by markdown-it: ${text}`);
  const pandocNotes = onlyPandoc.map(({ line, text }) => `line ${line} unrecognized only by Pandoc: ${text}`);

  return [...markdownItNotes, ...pandocNotes];
}

function diffJson(markdownIt: unknown, pandoc: unknown, path: string): string[] {
  if (JSON.stringify(markdownIt) === JSON.stringify(pandoc)) return [];
  const bothObjects = isObject(markdownIt) && isObject(pandoc);
  if (!bothObjects) return [`${path}: markdown-it ${JSON.stringify(markdownIt)}, Pandoc ${JSON.stringify(pandoc)}`];
  const markdownItKeys = Object.keys(markdownIt);
  const pandocKeys = Object.keys(pandoc);
  const keys = new Set([...markdownItKeys, ...pandocKeys]);

  return [...keys].flatMap((key) => {
    const markdownItValue: unknown = Reflect.get(markdownIt, key);
    const pandocValue: unknown = Reflect.get(pandoc, key);

    return diffJson(markdownItValue, pandocValue, `${path}.${key}`);
  });
}

function isObject(value: unknown): value is object {
  return typeof value === 'object' && value !== null;
}

function formatDifference({ name, ast, unrecognized }: Difference): string {
  const notes = [...ast, ...unrecognized];
  if (notes.length === 0) return `  ${name}: identical AST and unrecognized`;

  return [`  ${name}: differs`, ...notes.map((note) => `    ${note}`)].join('\n');
}
