import type { Feature } from './generated/ast.ts';

export type UncheckedFeature = Feature;

export type SpecParser = (source: string) => UncheckedFeature;

export const parseSpec: SpecParser = () => {
  throw new Error('not implemented');
};
