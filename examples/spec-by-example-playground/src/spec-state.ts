import type { ParseSpec, SpecAst, SpecReader } from '@computerwwwizards/spec-by-example-parser';
import type { FormatId, SpecFormat, Transcoding } from './formats.ts';
import type { Preset } from './presets.ts';

export type FormatReader = { read: SpecReader; parse: ParseSpec };

/** A text and the format it was written in, read by that format's reader. */
export type AstSource = { specText: string; formatId: FormatId };

export type SpecState = {
  preset: Preset;
  format: SpecFormat;
  specText: string;
  readers: Partial<Record<FormatId, FormatReader>>;
  /**
   * A format chosen before the reader of the text's format arrived. The text
   * switches when that reader arrives, so whatever is typed or chosen until
   * then is what gets switched.
   */
  switchingTo: SpecFormat | undefined;
  /**
   * The last text whose reader was there. The AST on screen is read from it,
   * so it stays on screen while the reader of a newer text downloads.
   */
  astSource: AstSource | undefined;
};

export type SpecAction =
  | { type: 'typed'; specText: string }
  | { type: 'presetChosen'; preset: Preset }
  | { type: 'formatChosen'; format: SpecFormat }
  | { type: 'readerLoaded'; formatId: FormatId; read: SpecReader };

export type Transcode = (specText: string, transcoding: Transcoding) => string;

export type SpecReducerOptions = {
  transcode: Transcode;
  createParser: (read: SpecReader) => ParseSpec;
};

export function createSpecState(preset: Preset, format: SpecFormat): SpecState {
  const specText = preset.specTexts[format.id];

  return { preset, format, specText, readers: {}, switchingTo: undefined, astSource: undefined };
}

/**
 * Every change to the Spec pane goes through one reducer, so a reader that
 * arrives late always works on the text as it is then, never on a copy taken
 * before it started loading.
 */
export function createSpecReducer({ transcode, createParser }: SpecReducerOptions) {
  const switchFormat = (state: SpecState, read: SpecReader, to: SpecFormat): SpecState => {
    const transcoding = { read, from: state.format, to };
    const specText = transcode(state.specText, transcoding);

    return { ...state, format: to, specText, switchingTo: undefined };
  };

  const readWhenPossible = (state: SpecState): SpecState => {
    const { astSource: shown, specText, format } = state;
    const isShown = shown?.specText === specText && shown.formatId === format.id;
    if (isShown || !state.readers[format.id]) return state;
    const astSource = { specText, formatId: format.id };

    return { ...state, astSource };
  };

  const reduce = (state: SpecState, action: SpecAction): SpecState => {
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
        const reader = state.readers[state.format.id];
        if (!reader) return { ...state, switchingTo: action.format };

        return switchFormat(state, reader.read, action.format);
      }
      case 'readerLoaded': {
        const parse = createParser(action.read);
        const readers = { ...state.readers, [action.formatId]: { read: action.read, parse } };
        const withReader = { ...state, readers };
        const readsTheText = action.formatId === state.format.id;
        if (!readsTheText || !state.switchingTo) return withReader;

        return switchFormat(withReader, action.read, state.switchingTo);
      }
    }
  };

  return function reduceSpec(state: SpecState, action: SpecAction): SpecState {
    const reduced = reduce(state, action);

    return readWhenPossible(reduced);
  };
}

/** Reads the AST on screen; `undefined` only until the first reader arrives. */
export function parseAstOnScreen({ astSource, readers }: Pick<SpecState, 'astSource' | 'readers'>): SpecAst | undefined {
  if (!astSource) return undefined;
  const reader = readers[astSource.formatId];

  return reader?.parse(astSource.specText);
}

/**
 * An AST read from an older text, or from one a keystroke behind, may report
 * lines that the text on screen no longer holds. Only the lines still holding
 * the reported text stay, so a red line number never points at another line.
 */
export function pointAtTextOnScreen(ast: SpecAst, specText: string): SpecAst {
  const lines = specText.split(/\r\n?|\n/);
  const unrecognized = ast.unrecognized.filter(({ line, text }) => lines[line - 1] === text);
  if (unrecognized.length === ast.unrecognized.length) return ast;

  return { ...ast, unrecognized };
}
