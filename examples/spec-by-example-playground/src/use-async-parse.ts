import type { SpecAst } from '@computerwwwizards/spec-by-example-parser';
import { useEffect, useState } from 'react';

export type AsyncParsed = {
  ast: SpecAst;
  parseMs: number;
  /** False while a newer text is being parsed and this result is the previous one. */
  isCurrent: boolean;
};

type Settled = { ast: SpecAst; parseMs: number; specText: string; parse: (specText: string) => Promise<SpecAst> };

/**
 * Parses with a parser that answers with a promise, keeping the last answer
 * on screen until the next one lands, so the view does not flash empty.
 */
export function useAsyncParse(
  parse: ((specText: string) => Promise<SpecAst>) | undefined,
  specText: string,
): AsyncParsed | undefined {
  const [settled, setSettled] = useState<Settled>();

  useEffect(() => {
    if (!parse) return;
    let isStale = false;
    const startedAt = performance.now();

    parse(specText).then(
      (ast) => {
        const parseMs = performance.now() - startedAt;
        if (!isStale) setSettled({ ast, parseMs, specText, parse });
      },
      // A rejected read means the reader stopped; its status already says why.
      () => undefined,
    );

    return () => {
      isStale = true;
    };
  }, [parse, specText]);

  if (!parse || !settled || settled.parse !== parse) return undefined;
  const isCurrent = settled.specText === specText;

  return { ast: settled.ast, parseMs: settled.parseMs, isCurrent };
}
