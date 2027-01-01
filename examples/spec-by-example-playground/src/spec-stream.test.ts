import {
  concept,
  createSpecParser,
  defaultSpecRules,
  description,
  scenario,
  steps,
  title,
  type SpecAst,
} from '@computerwwwizards/spec-by-example-parser';
import { createMarkdownItReader } from '@computerwwwizards/spec-by-example-readers/markdown-it';
import { expect, it } from 'vitest';
import { toStream, type StreamOptions } from './spec-stream.ts';
import draftSpec from './specs/free-shipping-draft.spec.md?raw';
import refundsSpec from './specs/refunds.spec.md?raw';

const createRefundsParser = () => {
  const specRules = [
    title(),
    description(),
    concept({ under: 'Concepts' }),
    scenario({ under: 'Scenarios' }),
    steps({ list: 'ordered', mode: 'sequential' }),
  ];
  const read = createMarkdownItReader();

  return createSpecParser({ rules: specRules, read });
};

const streamOf = (text: string, chunkSize: number) =>
  new ReadableStream<string>({
    start(controller) {
      for (let start = 0; start < text.length; start += chunkSize) {
        const piece = text.slice(start, start + chunkSize);
        controller.enqueue(piece);
      }
      controller.close();
    },
  });

const collect = async (text: string, chunkSize: number, options?: StreamOptions) => {
  const parseSpec = createRefundsParser();
  const parseStream = toStream(parseSpec, options);
  const specStream = streamOf(text, chunkSize);

  return Array.fromAsync(parseStream(specStream));
};

const describeChunk = ({ concepts, scenarios, unrecognized }: SpecAst) => ({
  concepts: concepts.length,
  scenarios: scenarios.map(({ name, body }) => `${name} (${body.steps.length})`),
  unrecognized: unrecognized.length,
});

it('splits RFC example 2 when another concept or scenario starts', async () => {
  const chunks = await collect(refundsSpec, 7);
  const described = chunks.map(describeChunk);

  expect(described).toEqual([
    { concepts: 1, scenarios: [], unrecognized: 0 },
    { concepts: 1, scenarios: ['Refund to the card on day 30 (2)'], unrecognized: 0 },
    { concepts: 1, scenarios: ['Refund in store credit on day 31 (2)'], unrecognized: 0 },
  ]);
});

it('gives the same chunks however the text is cut', async () => {
  const byCharacter = await collect(refundsSpec, 1);
  const whole = await collect(refundsSpec, refundsSpec.length);

  expect(byCharacter).toEqual(whole);
});

it('splits at each step with the callback of the RFC', async () => {
  const countSteps = ({ scenarios }: SpecAst) => scenarios.flatMap(({ body }) => body.steps).length;
  const splitWhen = (before: SpecAst, now: SpecAst) => countSteps(now) > countSteps(before);
  const chunks = await collect(refundsSpec, 11, { splitWhen });
  const stepCounts = chunks.map(({ scenarios }) => scenarios.flatMap(({ body }) => body.steps).length);

  expect(stepCounts).toEqual([0, 1, 1, 1, 1]);
});

it('holds the scenarios of a broken spec and reports every unrecognized line last', async () => {
  const specRules = defaultSpecRules();
  const read = createMarkdownItReader();
  const parseSpec = createSpecParser({ rules: specRules, read });
  const parseStream = toStream(parseSpec);
  const specStream = streamOf(draftSpec, 5);
  const chunks = await Array.fromAsync(parseStream(specStream));
  const lastChunk = chunks.at(-1);
  const unrecognizedLines = lastChunk?.unrecognized.map(({ line }) => line);

  expect(chunks).toHaveLength(1);
  expect(unrecognizedLines).toEqual([9, 10, 11, 12, 14, 17, 19]);
});
