import { readFileSync } from 'node:fs';
import {
  createSpecParser,
  defaultSpecRules,
  type SpecAst,
} from '@computerwwwizards/spec-by-example-parser';
import createFeature, { type StepRegistrationFn } from '@computerwwwizards/spec-glue';
import { expect, it } from 'vitest';
import { createMarkdownItReader } from './markdown-it-reader.ts';
import { createYamlReader } from './yaml-reader.ts';
import yamlReaderSpec from './yaml-reader.spec.md?raw';

type UnrecognizedLine = SpecAst['unrecognized'][number];

for (const specScenario of createFeature(yamlReaderSpec).scenarios.values()) {
  bindSteps(specScenario.Step);

  it(specScenario.title, () => specScenario.run());
}

function bindSteps(Step: StepRegistrationFn) {
  const readFixture = (file: string) => {
    const fixtureUrl = new URL(`./fixtures/${file}`, import.meta.url);

    return readFileSync(fixtureUrl, 'utf8');
  };
  const parseBoth = (yamlText: string, markdownText: string) => {
    const specRules = defaultSpecRules();
    const readYaml = createYamlReader();
    const readMarkdown = createMarkdownItReader();
    const parseYaml = createSpecParser({ rules: specRules, read: readYaml });
    const parseMarkdown = createSpecParser({ rules: specRules, read: readMarkdown });
    const yamlAst = parseYaml(yamlText);
    const markdownAst = parseMarkdown(markdownText);

    return { yamlAst, markdownAst };
  };

  Step(
    'the developer parses the YAML spec {yamlFile} and its Markdown version {markdownFile}',
    ({ yamlFile, markdownFile }, { store }) => {
      const yamlText = readFixture(yamlFile);
      const markdownText = readFixture(markdownFile);
      const asts = parseBoth(yamlText, markdownText);

      store.register('asts', asts);
      store.register('listed', []);
    },
  );

  Step('the developer parses an empty text in both formats', (_, { store }) => {
    const asts = parseBoth('', '');

    store.register('asts', asts);
  });

  Step('both give the same AST', (_, { store }) => {
    const { yamlAst, markdownAst } = store.get<Record<string, SpecAst>>('asts');

    expect(yamlAst).toEqual(markdownAst);
  });

  Step('line {line} is unrecognized: {text}', ({ line, text }, { store }) => {
    const { yamlAst } = store.get<Record<string, SpecAst>>('asts');
    const listed = store.get<UnrecognizedLine[]>('listed');
    const unrecognizedLine = { line: Number(line), text };

    expect(yamlAst.unrecognized).toContainEqual(unrecognizedLine);
    listed.push(unrecognizedLine);
  });

  Step('no other line is unrecognized', (_, { store }) => {
    const { yamlAst } = store.get<Record<string, SpecAst>>('asts');
    const listed = store.get<UnrecognizedLine[]>('listed');

    expect(yamlAst.unrecognized).toEqual(listed);
  });

  Step('apart from the unrecognized lines, both give the same AST', (_, { store }) => {
    const { yamlAst, markdownAst } = store.get<Record<string, SpecAst>>('asts');
    const { unrecognized: yamlLines, ...yamlRest } = yamlAst;
    const { unrecognized: markdownLines, ...markdownRest } = markdownAst;

    expect(yamlRest).toEqual(markdownRest);
  });
}
