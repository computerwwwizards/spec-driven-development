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
import { createProblemReporter } from './problem-reporter.ts';
import draftSpec from './specs/free-shipping-draft.spec.md?raw';
import cleanSpec from './specs/free-shipping.spec.md?raw';

const createReporter = () => {
  const specRules = [
    title(),
    description(),
    scenario({ under: 'Scenarios' }),
    steps({ list: 'ordered', mode: 'sequential' }),
    loop({ table: 'Loop' }),
  ];
  const read = createMarkdownItReader();
  const parseSpec = createSpecParser({ rules: specRules, read });

  return createProblemReporter(parseSpec);
};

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
