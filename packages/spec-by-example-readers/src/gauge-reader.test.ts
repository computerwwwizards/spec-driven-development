import { readFileSync } from 'node:fs';
import {
  createSpecParser,
  defaultSpecRules,
  type SpecAst,
} from '@computerwwwizards/spec-by-example-parser';
import createFeature, { type StepRegistrationFn } from '@computerwwwizards/spec-glue';
import { expect, it } from 'vitest';
import { createMarkdownItReader } from './markdown-it-reader.ts';
import { createGaugeReader } from './gauge-reader.ts';
import gaugeReaderSpec from './gauge-reader.spec.md?raw';

type UnrecognizedLine = SpecAst['unrecognized'][number];

for (const specScenario of createFeature(gaugeReaderSpec).scenarios.values()) {
  bindSteps(specScenario.Step);

  it(specScenario.title, () => specScenario.run());
}

function bindSteps(Step: StepRegistrationFn) {
  const readFixture = (file: string) => {
    const fixtureUrl = new URL(`./fixtures/${file}`, import.meta.url);

    return readFileSync(fixtureUrl, 'utf8');
  };
  const parseBoth = (gaugeText: string, markdownText: string) => {
    const specRules = defaultSpecRules();
    const readGauge = createGaugeReader();
    const readMarkdown = createMarkdownItReader();
    const parseGauge = createSpecParser({ rules: specRules, read: readGauge });
    const parseMarkdown = createSpecParser({ rules: specRules, read: readMarkdown });
    const gaugeAst = parseGauge(gaugeText);
    const markdownAst = parseMarkdown(markdownText);

    return { gaugeAst, markdownAst };
  };

  Step(
    'the developer parses the Gauge spec {gaugeFile} and its Markdown version {markdownFile}',
    ({ gaugeFile, markdownFile }, { store }) => {
      const gaugeText = readFixture(gaugeFile);
      const markdownText = readFixture(markdownFile);
      const asts = parseBoth(gaugeText, markdownText);

      store.register('asts', asts);
      store.register('listed', []);
    },
  );

  Step('the developer parses an empty text in both formats', (_, { store }) => {
    const asts = parseBoth('', '');

    store.register('asts', asts);
  });

  Step('both give the same AST', (_, { store }) => {
    const { gaugeAst, markdownAst } = store.get<Record<string, SpecAst>>('asts');

    expect(gaugeAst).toEqual(markdownAst);
  });

  Step('both give the same AST apart from the concepts', (_, { store }) => {
    const { gaugeAst, markdownAst } = store.get<Record<string, SpecAst>>('asts');
    const markdownWithoutConcepts = { ...markdownAst, concepts: [] };

    expect(markdownAst.concepts).not.toEqual([]);
    expect(gaugeAst).toEqual(markdownWithoutConcepts);
  });

  Step('line {line} is unrecognized: {text}', ({ line, text }, { store }) => {
    const { gaugeAst } = store.get<Record<string, SpecAst>>('asts');
    const listed = store.get<UnrecognizedLine[]>('listed');
    const unrecognizedLine = { line: Number(line), text };

    expect(gaugeAst.unrecognized).toContainEqual(unrecognizedLine);
    listed.push(unrecognizedLine);
  });

  Step('no other line is unrecognized', (_, { store }) => {
    const { gaugeAst } = store.get<Record<string, SpecAst>>('asts');
    const listed = store.get<UnrecognizedLine[]>('listed');

    expect(gaugeAst.unrecognized).toEqual(listed);
  });

  Step('apart from the unrecognized lines, both give the same AST', (_, { store }) => {
    const { gaugeAst, markdownAst } = store.get<Record<string, SpecAst>>('asts');
    const { unrecognized: gaugeLines, ...gaugeRest } = gaugeAst;
    const { unrecognized: markdownLines, ...markdownRest } = markdownAst;

    expect(gaugeRest).toEqual(markdownRest);
  });
}
