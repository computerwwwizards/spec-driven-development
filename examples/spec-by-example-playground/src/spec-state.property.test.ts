import type { SpecAst, SpecReader } from '@computerwwwizards/spec-by-example-parser';
import * as fc from 'fast-check';
import { beforeAll, describe, expect, it } from 'vitest';
import { createFormats, createParser, type FormatId, type SpecFormat, transcode } from './formats.ts';
import { createFixtures } from './fixtures/fixtures.ts';
import { createPresets, type Preset } from './presets.ts';
import { createSpecReducer, createSpecState, parseAstOnScreen, pointAtTextOnScreen, type SpecAction, type SpecState } from './spec-state.ts';

const enum Runs {
  count = 60,
  timeoutMilliseconds = 120_000,
}

type Step =
  | { kind: 'retitle'; word: string }
  | { kind: 'scribble' }
  | { kind: 'chooseFormat'; formatId: FormatId }
  | { kind: 'chooseExample'; presetId: string }
  | { kind: 'readerArrives' };

function stepArbitrary(presets: Preset[]) {
  const formats = createFormats();
  const formatIds = formats.map(({ id }) => id);
  const presetIds = presets.map(({ id }) => id);

  return fc.oneof(
    fc.record({ kind: fc.constant('retitle' as const), word: fc.constantFrom('now', 'members', 'x') }),
    fc.constant({ kind: 'scribble' as const }),
    fc.record({ kind: fc.constant('chooseFormat' as const), formatId: fc.constantFrom(...formatIds) }),
    fc.record({ kind: fc.constant('chooseExample' as const), presetId: fc.constantFrom(...presetIds) }),
    fc.constant({ kind: 'readerArrives' as const }),
  );
}

function withoutUnrecognized({ unrecognized: _unrecognized, ...rest }: SpecAst) {
  return rest;
}

describe('the AST on screen, whatever the order of format changes, typing, examples and readers', () => {
  let formats: SpecFormat[];
  let presets: Preset[];
  let readers: Record<FormatId, SpecReader>;

  beforeAll(async () => {
    formats = createFormats();
    const fixtures = createFixtures();
    presets = [...createPresets(), ...fixtures];
    const loaded = await Promise.all(formats.map(async (format): Promise<[FormatId, SpecReader]> => [format.id, await format.loadReader()]));
    readers = Object.fromEntries(loaded) as Record<FormatId, SpecReader>;
  });

  it('is what the reader of the text’s format reads once nothing loads, never marks a line that does not hold its text, and no format change alone changes it', () => {
    const reduce = createSpecReducer({ transcode, createParser });
    const shownAst = (state: SpecState) => {
      const parsed = parseAstOnScreen(state);

      return parsed && pointAtTextOnScreen(parsed, state.specText);
    };
    const toAction = (state: SpecState, step: Step): SpecAction | undefined => {
      switch (step.kind) {
        case 'retitle': {
          const [firstLine = '', ...rest] = state.specText.split('\n');
          const specText = [`${firstLine} ${step.word}`, ...rest].join('\n');

          return { type: 'typed', specText };
        }
        case 'scribble':
          return { type: 'typed', specText: `${state.specText}\nthis line means nothing\n` };
        case 'chooseFormat': {
          const format = formats.find(({ id }) => id === step.formatId);

          return format && { type: 'formatChosen', format };
        }
        case 'chooseExample': {
          const preset = presets.find(({ id }) => id === step.presetId);

          return preset && { type: 'presetChosen', preset };
        }
        case 'readerArrives': {
          const formatId = state.format.id;
          if (state.readers[formatId]) return undefined;

          return { type: 'readerLoaded', formatId, read: readers[formatId] };
        }
      }
    };
    const [firstPreset] = presets;
    const [firstFormat] = formats;
    if (!firstPreset || !firstFormat) throw new Error('No example or format');

    const property = fc.property(fc.array(stepArbitrary(presets), { maxLength: 12 }), (steps) => {
      let state = createSpecState(firstPreset, firstFormat);
      const settle = [...steps, { kind: 'readerArrives' as const }, { kind: 'readerArrives' as const }, { kind: 'readerArrives' as const }];

      for (const step of settle) {
        const action = toAction(state, step);
        if (!action) continue;
        const before = shownAst(state);
        state = reduce(state, action);
        const after = shownAst(state);
        const lines = state.specText.split(/\r\n?|\n/);

        for (const { line, text } of after?.unrecognized ?? []) expect(lines[line - 1]).toBe(text);
        if (before) expect(after).toBeDefined();
        const isLossless = before?.unrecognized.length === 0 && after?.unrecognized.length === 0;
        if (action.type === 'formatChosen' && before && after && isLossless) expect(withoutUnrecognized(after)).toEqual(withoutUnrecognized(before));
      }

      const isQuiet = state.readers[state.format.id] !== undefined && state.switchingTo === undefined;
      expect(isQuiet).toBe(true);
      const parse = createParser(readers[state.format.id]);
      const expected = parse(state.specText);
      expect(shownAst(state)).toEqual(expected);
    });

    fc.assert(property, { numRuns: Runs.count });
  }, Runs.timeoutMilliseconds);
});
