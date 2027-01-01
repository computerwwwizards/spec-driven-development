import { createSpecParser, defaultSpecRules } from '@computerwwwizards/spec-by-example-parser';
import { createMarkdownItReader } from '@computerwwwizards/spec-by-example-readers/markdown-it';
import { expect, it } from 'vitest';
import draftSpec from './fixtures/free-shipping-draft.spec.md?raw';
import { pointAtTextOnScreen } from './point-at-text-on-screen.ts';

function parseDraft() {
  const read = createMarkdownItReader();
  const rules = defaultSpecRules();
  const parse = createSpecParser({ rules, read });

  return parse(draftSpec);
}

it('keeps every unrecognized line when the text on screen is the text that was read', () => {
  const ast = parseDraft();

  expect(pointAtTextOnScreen(ast, draftSpec)).toBe(ast);
});

it('drops the unrecognized lines that now hold other text, as when a line was typed above them', () => {
  const ast = parseDraft();
  const typedAbove = `\n${draftSpec}`;
  const onScreen = pointAtTextOnScreen(ast, typedAbove);

  expect(ast.unrecognized.length).toBeGreaterThan(0);
  expect(onScreen.unrecognized).toEqual([]);
});
