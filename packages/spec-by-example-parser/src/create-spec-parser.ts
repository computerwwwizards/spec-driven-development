export type SpecAst = unknown;

export type SpecRule = unknown;

export type SpecReader = unknown;

export type ParseSpec = (specText: string) => SpecAst;

export type SpecParserOptions = {
  rules: SpecRule[];
  read?: SpecReader;
};

export const createSpecParser = (_options: SpecParserOptions): ParseSpec => {
  throw new Error('not implemented');
};
