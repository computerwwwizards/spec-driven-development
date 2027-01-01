import { readFileSync } from 'node:fs';
import {
  createSpecParser,
  defaultSpecRules,
  type SpecAst,
} from '@computerwwwizards/spec-by-example-parser';
import createFeature, { type StepRegistrationFn } from '@computerwwwizards/spec-glue';
import { expect, it } from 'vitest';
import { createMarkdownItReader } from './markdown-it-reader.ts';
import { createJsonReader } from './json-reader.ts';
import jsonReaderSpec from './json-reader.spec.md?raw';

type UnrecognizedLine = SpecAst['unrecognized'][number];

for (const specScenario of createFeature(jsonReaderSpec).scenarios.values()) {
  bindSteps(specScenario.Step);

  it(specScenario.title, () => specScenario.run());
}

function bindSteps(Step: StepRegistrationFn) {
  const readFixture = (file: string) => {
    const fixtureUrl = new URL(`./fixtures/${file}`, import.meta.url);

    return readFileSync(fixtureUrl, 'utf8');
  };
  const parseBoth = (jsonText: string, markdownText: string) => {
    const specRules = defaultSpecRules();
    const readJson = createJsonReader();
    const readMarkdown = createMarkdownItReader();
    const parseJson = createSpecParser({ rules: specRules, read: readJson });
    const parseMarkdown = createSpecParser({ rules: specRules, read: readMarkdown });
    const jsonAst = parseJson(jsonText);
    const markdownAst = parseMarkdown(markdownText);

    return { jsonAst, markdownAst };
  };

  Step(
    'the developer parses the JSON spec {jsonFile} and its Markdown version {markdownFile}',
    ({ jsonFile, markdownFile }, { store }) => {
      const jsonText = readFixture(jsonFile);
      const markdownText = readFixture(markdownFile);
      const asts = parseBoth(jsonText, markdownText);

      store.register('asts', asts);
      store.register('listed', []);
    },
  );

  Step('the developer parses an empty text in both formats', (_, { store }) => {
    const asts = parseBoth('', '');

    store.register('asts', asts);
  });

  Step('both give the same AST', (_, { store }) => {
    const { jsonAst, markdownAst } = store.get<Record<string, SpecAst>>('asts');

    expect(jsonAst).toEqual(markdownAst);
  });

  Step('line {line} is unrecognized: {text}', ({ line, text }, { store }) => {
    const { jsonAst } = store.get<Record<string, SpecAst>>('asts');
    const listed = store.get<UnrecognizedLine[]>('listed');
    const unrecognizedLine = { line: Number(line), text };

    expect(jsonAst.unrecognized).toContainEqual(unrecognizedLine);
    listed.push(unrecognizedLine);
  });

  Step('no other line is unrecognized', (_, { store }) => {
    const { jsonAst } = store.get<Record<string, SpecAst>>('asts');
    const listed = store.get<UnrecognizedLine[]>('listed');

    expect(jsonAst.unrecognized).toEqual(listed);
  });

  Step('apart from the unrecognized lines, both give the same AST', (_, { store }) => {
    const { jsonAst, markdownAst } = store.get<Record<string, SpecAst>>('asts');
    const { unrecognized: jsonLines, ...jsonRest } = jsonAst;
    const { unrecognized: markdownLines, ...markdownRest } = markdownAst;

    expect(jsonRest).toEqual(markdownRest);
  });
}
