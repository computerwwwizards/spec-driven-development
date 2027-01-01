import { expect, it } from 'vitest';
import { createWordLinter, type WordRule } from './word-linter.ts';

const vague: WordRule = { id: 'vague', words: 'correctly, as expected', message: 'Say which result to expect.', level: 'error' };

it('finds each listed word, with where it sits on its line', () => {
  const lint = createWordLinter([vague]);
  const findings = lint('# Title\n\n1. the cost is calculated correctly\n2. it works as expected');

  expect(findings).toEqual([
    {
      rule: 'vague',
      level: 'error',
      lines: { first: 3, last: 3 },
      span: { start: 26, end: 35 },
      message: '"correctly": Say which result to expect.',
    },
    {
      rule: 'vague',
      level: 'error',
      lines: { first: 4, last: 4 },
      span: { start: 12, end: 23 },
      message: '"as expected": Say which result to expect.',
    },
  ]);
});

it('ignores case but not word boundaries', () => {
  const lint = createWordLinter([vague]);
  const messages = lint('Correctly\nincorrectly\ncorrectlyish').map(({ message }) => message);

  expect(messages).toEqual(['"Correctly": Say which result to expect.']);
});

it('finds nothing for a rule with no words', () => {
  const empty: WordRule = { ...vague, words: ' , ' };
  const lint = createWordLinter([empty]);

  expect(lint('correctly')).toEqual([]);
});

it('reads a word with regular expression characters literally', () => {
  const dots: WordRule = { ...vague, words: 'etc.' };
  const lint = createWordLinter([dots]);
  const found = lint('apples, etc.\netcx').map(({ lines }) => lines?.first);

  expect(found).toEqual([1]);
});
