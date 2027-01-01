import {
  createSpecParser,
  type SpecAst,
  type SpecReader,
  type SpecRule,
} from '@computerwwwizards/spec-by-example-parser';
import type { PandocReader } from './pandoc/pandoc-reader.ts';

export type ReaderId = 'pandoc' | 'built-in';

export type ParseWithPandoc = (specText: string) => Promise<SpecAst>;

/**
 * `read` must answer synchronously, but Pandoc answers from a worker, so the
 * nodes are read first and the parser gets a reader that hands them back.
 */
export function createPandocParse(reader: PandocReader, rules: SpecRule[]): ParseWithPandoc {
  return async (specText) => {
    const { nodes } = await reader.read(specText);
    const readAlreadyRead: SpecReader = () => nodes;
    const parseSpec = createSpecParser({ rules, read: readAlreadyRead });

    return parseSpec(specText);
  };
}
