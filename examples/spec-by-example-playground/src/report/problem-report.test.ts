import {
  createSpecParser,
  description,
  loop,
  scenario,
  steps,
  title,
} from '@computerwwwizards/spec-by-example-parser';
import { createMarkdownItReader } from '@computerwwwizards/spec-by-example-readers/markdown-it';
import { expect, it } from 'vitest';
import { createProblemReporter, findProblems, type Finding, type Linter } from './problem-report.ts';
import draftSpec from '../specs/free-shipping-draft.spec.md?raw';
import cleanSpec from '../specs/free-shipping.spec.md?raw';

const createParseSpec = () => {
  const specRules = [
    title(),
    description(),
    scenario({ under: 'Scenarios' }),
    steps({ list: 'ordered', mode: 'sequential' }),
    loop({ table: 'Loop' }),
  ];
  const read = createMarkdownItReader();

  return createSpecParser({ rules: specRules, read });
};

const createReporter = () => {
  const parseSpec = createParseSpec();

  return createProblemReporter(parseSpec);
};

const noLint: Linter = () => [];

it('reports the draft of RFC example 3 as it prints it', () => {
  const reportProblems = createReporter();
  const expectedReport = [
    '4 problems',
    '',
    'line 9: no rule recognizes this',
    '   9 | | total | shipping |',
    '  10 | | ----- | -------- |',
    '  11 | | 49.99 | 5        |',
    '  12 | | 50    | 0        |',
    '',
    'line 14: no rule recognizes this',
    '  14 | : Lop: orders',
    '',
    'line 17: no rule recognizes this',
    '  17 | 2) the shipping cost is {shipping} dollars',
    '',
    'line 19: no rule recognizes this',
    '  19 | ### Shipping cost of an empty order',
  ].join('\n');

  expect(reportProblems(draftSpec)).toBe(expectedReport);
});

it('reports no problems for a clean spec', () => {
  const reportProblems = createReporter();

  expect(reportProblems(cleanSpec)).toBe('0 problems');
});

it('reports a spec without scenarios', () => {
  const reportProblems = createReporter();

  expect(reportProblems('')).toBe('1 problem\n\nno scenarios found');
});

it('finds one error for each run of unrecognized lines', () => {
  const parseSpec = createParseSpec();
  const ast = parseSpec(draftSpec);
  const findings = findProblems({ ast, specText: draftSpec, lint: noLint });
  const shown = findings.map(({ level, lines }) => [level, lines]);

  expect(shown).toEqual([
    ['error', { first: 9, last: 12 }],
    ['error', { first: 14, last: 14 }],
    ['error', { first: 17, last: 17 }],
    ['error', { first: 19, last: 19 }],
  ]);
});

it('finds a spec without scenarios, with no line to point at', () => {
  const parseSpec = createParseSpec();
  const specText = '# Free shipping';
  const ast = parseSpec(specText);
  const findings = findProblems({ ast, specText, lint: noLint });

  expect(findings).toEqual([{ rule: 'no-scenarios', level: 'error', message: 'no scenarios found' }]);
});

it('adds what the linter finds, in line order', () => {
  const parseSpec = createParseSpec();
  const ast = parseSpec(draftSpec);
  const onTitle: Finding = { rule: 'fake', level: 'suggestion', lines: { first: 1, last: 1 }, message: 'a title' };
  const lint: Linter = () => [onTitle];
  const findings = findProblems({ ast, specText: draftSpec, lint });
  const firstLines = findings.map(({ lines }) => lines?.first);

  expect(firstLines).toEqual([1, 9, 14, 17, 19]);
});

