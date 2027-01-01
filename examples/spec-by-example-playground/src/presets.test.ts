import { expect, it } from 'vitest';
import { createPresets } from './presets.ts';

it('every preset but the draft reads with no unrecognized line', () => {
  const presets = createPresets();
  const clean = presets.filter(({ id }) => id !== 'free-shipping-draft');
  const unrecognizedByFile = clean.map(({ fileName, specText, parseSpec }) => {
    const { unrecognized } = parseSpec(specText);

    return [fileName, unrecognized];
  });
  const expected = clean.map(({ fileName }) => [fileName, []]);

  expect(unrecognizedByFile).toEqual(expected);
});
