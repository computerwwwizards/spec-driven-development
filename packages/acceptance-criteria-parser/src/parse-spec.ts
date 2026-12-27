export type UncheckedFeature = unknown;

export type SpecParser = (source: string) => UncheckedFeature;

export const parseSpec: SpecParser = () => {
  throw new Error('not implemented');
};
