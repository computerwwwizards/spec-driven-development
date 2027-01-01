import { readFileSync } from 'node:fs';
import {
  createSpecParser,
  defaultSpecRules,
  type SpecAst,
} from '@computerwwwizards/spec-by-example-parser';
import createFeature, { type StepRegistrationFn } from '@computerwwwizards/spec-glue';
import { expect, it } from 'vitest';
import { createGherkinReader } from './gherkin-reader.ts';
import gherkinReaderSpec from './gherkin-reader.spec.md?raw';
import { createMarkdownItReader } from './markdown-it-reader.ts';

type UnrecognizedLine = SpecAst['unrecognized'][number];

for (const specScenario of createFeature(gherkinReaderSpec).scenarios.values()) {
  bindSteps(specScenario.Step);

  it(specScenario.title, () => specScenario.run());
}

function bindSteps(Step: StepRegistrationFn) {
  const readFixture = (file: string) => {
    const fixtureUrl = new URL(`./fixtures/${file}`, import.meta.url);

    return readFileSync(fixtureUrl, 'utf8');
  };
  const parseBoth = (gherkinText: string, markdownText: string) => {
    const specRules = defaultSpecRules();
    const readGherkin = createGherkinReader();
    const readMarkdown = createMarkdownItReader();
    const parseGherkin = createSpecParser({ rules: specRules, read: readGherkin });
    const parseMarkdown = createSpecParser({ rules: specRules, read: readMarkdown });
    const gherkinAst = parseGherkin(gherkinText);
    const markdownAst = parseMarkdown(markdownText);

    return { gherkinAst, markdownAst };
  };

  Step(
    'the developer parses the Gherkin spec {gherkinFile} and its Markdown version {markdownFile}',
    ({ gherkinFile, markdownFile }, { store }) => {
      const gherkinText = readFixture(gherkinFile);
      const markdownText = readFixture(markdownFile);
      const asts = parseBoth(gherkinText, markdownText);

      store.register('asts', asts);
      store.register('listed', []);
    },
  );

  Step('the developer parses an empty text in both formats', (_, { store }) => {
    const asts = parseBoth('', '');

    store.register('asts', asts);
  });

  Step('both give the same AST', (_, { store }) => {
    const { gherkinAst, markdownAst } = store.get<Record<string, SpecAst>>('asts');

    expect(gherkinAst).toEqual(markdownAst);
  });

  Step('apart from the concepts, both give the same AST', (_, { store }) => {
    const { gherkinAst, markdownAst } = store.get<Record<string, SpecAst>>('asts');
    const withoutConcepts = { ...markdownAst, concepts: [] };

    expect(markdownAst.concepts).not.toEqual([]);
    expect(gherkinAst).toEqual(withoutConcepts);
  });

  Step('line {line} is unrecognized: {text}', ({ line, text }, { store }) => {
    const { gherkinAst } = store.get<Record<string, SpecAst>>('asts');
    const listed = store.get<UnrecognizedLine[]>('listed');
    const unrecognizedLine = { line: Number(line), text };

    expect(gherkinAst.unrecognized).toContainEqual(unrecognizedLine);
    listed.push(unrecognizedLine);
  });

  Step('no other line is unrecognized', (_, { store }) => {
    const { gherkinAst } = store.get<Record<string, SpecAst>>('asts');
    const listed = store.get<UnrecognizedLine[]>('listed');

    expect(gherkinAst.unrecognized).toEqual(listed);
  });

  Step('apart from the unrecognized lines, both give the same AST', (_, { store }) => {
    const { gherkinAst, markdownAst } = store.get<Record<string, SpecAst>>('asts');
    const { unrecognized: gherkinLines, ...gherkinRest } = gherkinAst;
    const { unrecognized: markdownLines, ...markdownRest } = markdownAst;

    expect(gherkinRest).toEqual(markdownRest);
  });
}
