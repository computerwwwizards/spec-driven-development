import { readFileSync } from 'node:fs';
import createFeature, { type StepRegistrationFn } from '@computerwwwizards/spec-glue';
import { expect, it } from 'vitest';
import {
  createSpecParser,
  description,
  loop,
  scenario,
  steps,
  title,
  type SpecAst,
} from './create-spec-parser.ts';
import markdown from './parse-spec.spec.md?raw';

const bindSteps = (Step: StepRegistrationFn) => {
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
    const parseSpec = createSpecParser({ rules: specRules });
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
};

for (const specScenario of createFeature(markdown).scenarios.values()) {
  bindSteps(specScenario.Step);

  it(specScenario.title, () => specScenario.run());
}
