import { expect, it } from 'vitest';
import { createSpecParser, title, type SpecNode, type SpecReader } from './create-spec-parser.ts';

it('builds the AST from the nodes of the reader it receives, whatever the format', () => {
  const specText = 'feature: Free shipping\nsteps are missing';
  const titleNode: SpecNode = { kind: 'title', words: [{ kind: 'text', text: 'Free shipping' }], lines: [1] };
  const otherNode: SpecNode = { kind: 'other', lines: [2] };
  const nodes = [titleNode, otherNode];
  const read: SpecReader = () => nodes;
  const specRules = [title()];
  const parseSpec = createSpecParser({ rules: specRules, read });

  const ast = parseSpec(specText);

  expect(ast).toEqual({
    title: 'Free shipping',
    concepts: [],
    scenarios: [],
    unrecognized: [{ line: 2, text: 'steps are missing' }],
  });
});
