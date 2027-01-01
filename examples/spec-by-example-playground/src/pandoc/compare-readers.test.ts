import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import {
  createSpecParser,
  defaultSpecRules,
  type SpecAst,
  type SpecRule,
} from '@computerwwwizards/spec-by-example-parser';
import { createPandocInstance } from 'pandoc-wasm/core';
import { expect, it } from 'vitest';
import { createPresets } from '../presets.ts';
import { readPandocJson } from './read-pandoc-json.ts';

type Case = { name: string; specText: string; rules: SpecRule[] };

type Difference = { name: string; ast: string[]; unrecognized: string[] };

/**
 * Runs the built-in reader and the Pandoc reader over the same specs with the
 * same rules, and lists every place where the AST or `unrecognized` differs.
 * Run `pnpm compare:readers` to print the report.
 */
it('the Pandoc reader and the built-in reader give the same AST and the same unrecognized lines', async () => {
  const toJson = await loadPandocInNode();
  const cases = collectCases();
  const differences: Difference[] = [];

  for (const { name, specText, rules } of cases) {
    const pandocJson = await toJson(specText);
    const parsedJson: unknown = JSON.parse(pandocJson);
    const nodes = readPandocJson(parsedJson, specText);
    const parseBuiltIn = createSpecParser({ rules });
    const parsePandoc = createSpecParser({ rules, read: () => nodes });
    const builtIn = parseBuiltIn(specText);
    const pandoc = parsePandoc(specText);
    const builtInAst = withoutUnrecognized(builtIn);
    const pandocAst = withoutUnrecognized(pandoc);
    const astDifferences = diffJson(builtInAst, pandocAst, 'ast');
    const unrecognizedDifferences = diffUnrecognized(builtIn, pandoc);

    differences.push({ name, ast: astDifferences, unrecognized: unrecognizedDifferences });
  }

  const report = differences.map(formatDifference).join('\n');
  console.info(`Built-in reader vs Pandoc reader\n${report}`);
  const differing = differences.filter(({ ast, unrecognized }) => ast.length + unrecognized.length > 0);
  const differingNames = differing.map(({ name }) => name);

  expect(differingNames).toEqual([]);
}, 60_000);

async function loadPandocInNode(): Promise<(specText: string) => Promise<string>> {
  const require = createRequire(import.meta.url);
  const wasmPath = require.resolve('pandoc-wasm/pandoc.wasm');
  const wasmBytes = readFileSync(wasmPath);
  const instance = await createPandocInstance(wasmBytes);
  const options = { from: 'commonmark+pipe_tables+sourcepos', to: 'json' };

  return async (specText) => {
    const { stdout } = await instance.convert(options, specText);

    return stdout;
  };
}

function collectCases(): Case[] {
  const presets = createPresets();
  const presetCases = presets.map(({ fileName, specText, rules }) => ({ name: fileName, specText, rules }));
  const shippingRules = presets.find(({ id }) => id === 'free-shipping')?.rules ?? [];
  const fixtureNames = ['free-shipping.spec.md', 'free-shipping-draft.spec.md'];
  const fixtureCases = fixtureNames.map((fileName) => {
    const fixtureUrl = new URL(`../../../../packages/spec-by-example-parser/src/fixtures/${fileName}`, import.meta.url);
    const specText = readFileSync(fixtureUrl, 'utf8');

    return { name: `fixture ${fileName}`, specText, rules: shippingRules };
  });
  const packageSpecUrl = new URL('../../../../packages/spec-by-example-parser/src/parse-spec.spec.md', import.meta.url);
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

function diffUnrecognized(builtIn: SpecAst, pandoc: SpecAst): string[] {
  const builtInLines = builtIn.unrecognized.map(({ line }) => line);
  const pandocLines = pandoc.unrecognized.map(({ line }) => line);
  const onlyBuiltIn = builtIn.unrecognized.filter(({ line }) => !pandocLines.includes(line));
  const onlyPandoc = pandoc.unrecognized.filter(({ line }) => !builtInLines.includes(line));
  const builtInNotes = onlyBuiltIn.map(({ line, text }) => `line ${line} unrecognized only by built-in: ${text}`);
  const pandocNotes = onlyPandoc.map(({ line, text }) => `line ${line} unrecognized only by Pandoc: ${text}`);

  return [...builtInNotes, ...pandocNotes];
}

function diffJson(builtIn: unknown, pandoc: unknown, path: string): string[] {
  if (JSON.stringify(builtIn) === JSON.stringify(pandoc)) return [];
  const bothObjects = isObject(builtIn) && isObject(pandoc);
  if (!bothObjects) return [`${path}: built-in ${JSON.stringify(builtIn)}, Pandoc ${JSON.stringify(pandoc)}`];
  const builtInKeys = Object.keys(builtIn);
  const pandocKeys = Object.keys(pandoc);
  const keys = new Set([...builtInKeys, ...pandocKeys]);

  return [...keys].flatMap((key) => {
    const builtInValue: unknown = Reflect.get(builtIn, key);
    const pandocValue: unknown = Reflect.get(pandoc, key);

    return diffJson(builtInValue, pandocValue, `${path}.${key}`);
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
