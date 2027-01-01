import type { SpecReader } from '@computerwwwizards/spec-by-example-parser';
import type { FormatId, SpecFormat, Transcoding } from './formats.ts';
import type { Preset } from './presets.ts';

export type SpecState = {
  preset: Preset;
  format: SpecFormat;
  specText: string;
  readers: Partial<Record<FormatId, SpecReader>>;
  /**
   * A format chosen before the reader of the text's format arrived. The text
   * switches when that reader arrives, so whatever is typed or chosen until
   * then is what gets switched.
   */
  switchingTo: SpecFormat | undefined;
};

export type SpecAction =
  | { type: 'typed'; specText: string }
  | { type: 'presetChosen'; preset: Preset }
  | { type: 'formatChosen'; format: SpecFormat }
  | { type: 'readerLoaded'; formatId: FormatId; read: SpecReader };

export type Transcode = (specText: string, transcoding: Transcoding) => string;

export function createSpecState(preset: Preset, format: SpecFormat): SpecState {
  const specText = preset.specTexts[format.id];

  return { preset, format, specText, readers: {}, switchingTo: undefined };
}

/**
 * Every change to the Spec pane goes through one reducer, so a reader that
 * arrives late always works on the text as it is then, never on a copy taken
 * before it started loading.
 */
export function createSpecReducer(transcode: Transcode) {
  const switchFormat = (state: SpecState, read: SpecReader, to: SpecFormat): SpecState => {
    const transcoding = { read, from: state.format, to };
    const specText = transcode(state.specText, transcoding);

    return { ...state, format: to, specText, switchingTo: undefined };
  };

  return function reduceSpec(state: SpecState, action: SpecAction): SpecState {
    switch (action.type) {
      case 'typed':
        return { ...state, specText: action.specText };
      case 'presetChosen': {
        // Every example is written in every format, so a pending switch needs no reader.
        const format = state.switchingTo ?? state.format;
        const specText = action.preset.specTexts[format.id];

        return { ...state, preset: action.preset, format, specText, switchingTo: undefined };
      }
      case 'formatChosen': {
        if (action.format === state.format) return { ...state, switchingTo: undefined };
        const read = state.readers[state.format.id];
        if (!read) return { ...state, switchingTo: action.format };

        return switchFormat(state, read, action.format);
      }
      case 'readerLoaded': {
        const readers = { ...state.readers, [action.formatId]: action.read };
        const withReader = { ...state, readers };
        const readsTheText = action.formatId === state.format.id;
        if (!readsTheText || !state.switchingTo) return withReader;

        return switchFormat(withReader, action.read, state.switchingTo);
      }
    }
  };
}
