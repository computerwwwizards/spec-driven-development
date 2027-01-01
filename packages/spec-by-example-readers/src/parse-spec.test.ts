import { readFileSync } from 'node:fs';
import {
  createSpecParser,
  description,
  loop,
  scenario,
  steps,
  title,
  type SpecAst,
  type SpecReader,
} from '@computerwwwizards/spec-by-example-parser';
import createFeature, { type StepRegistrationFn } from '@computerwwwizards/spec-glue';
import { describe, expect, it } from 'vitest';
import { createMarkdownItReader } from './markdown-it-reader.ts';
import { createNodePandocReader } from './node-pandoc-reader.ts';
import markdown from './parse-spec.spec.md?raw';

/** Every reader must give the same AST and the same `unrecognized`, so the one spec runs once per reader. */
function describeReader(readerName: string, createReader: () => SpecReader) {
  describe(readerName, () => {
    let reader: SpecReader | undefined;
    const read: SpecReader = (specText: string) => {
      reader ??= createReader();

      return reader(specText);
    };

    for (const specScenario of createFeature(markdown).scenarios.values()) {
      bindSteps(specScenario.Step, read);

      it(specScenario.title, () => specScenario.run(), 60_000);
    }
  });
}

function bindSteps(Step: StepRegistrationFn, read: SpecReader) {
  const readFixture = (file: string) => {
    const fixtureUrl = new URL(`./fixtures/${file}`, import.meta.url);

    return readFileSync(fixtureUrl, 'utf8');
  };

  Step('the developer parses the spec {file}', ({ file }, { store }) => {
    const specRules = [
      title(),
      description(),
      scenario({ under: 'Scenarios' }),
      steps({ list: 'ordered', mode: 'sequential' }),
      loop({ table: 'Loop' }),
    ];
    const parseSpec = createSpecParser({ rules: specRules, read });
    const specText = readFixture(file);
    const ast = parseSpec(specText);

    store.register('ast', ast);
  });

  Step('line {line} is unrecognized: {text}', ({ line, text }, { store }) => {
    const { unrecognized } = store.get<SpecAst>('ast');
    const unrecognizedLine = { line: Number(line), text };

    expect(unrecognized).toContainEqual(unrecognizedLine);
  });

  Step('the AST is {file}', ({ file }, { store }) => {
    const expectedJson = readFixture(file);
    const expectedAst = JSON.parse(expectedJson);
    const ast = store.get<SpecAst>('ast');

    expect(ast).toEqual(expectedAst);
  });
}

describeReader('markdown-it reader', createMarkdownItReader);
describeReader('Pandoc reader', createNodePandocReader);
