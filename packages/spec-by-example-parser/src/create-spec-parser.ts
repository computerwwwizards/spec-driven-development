import type { Feature } from './generated/ast.ts';

export type * from './generated/ast.ts';

export type SpecAst = Feature;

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
