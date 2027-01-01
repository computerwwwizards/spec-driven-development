import type { Finding, FindingLevel, Linter } from './problem-report.ts';

export type WordRule = {
  id: string;
  /** Comma separated, as the user types them. */
  words: string;
  message: string;
  level: FindingLevel;
};

export function createWordLinter(wordRules: WordRule[]): Linter {
  const patterns = wordRules.flatMap((rule) => {
    const pattern = toWordPattern(rule.words);

    return pattern ? [{ rule, pattern }] : [];
  });

  return (specText) => {
    const sourceLines = specText.split(/\r\n?|\n/);

    return sourceLines.flatMap((text, index) =>
      patterns.flatMap(({ rule, pattern }) => {
        const matches = [...text.matchAll(pattern)];

        return matches.map((match): Finding => {
          const [word] = match;
          const line = index + 1;
          const start = match.index;

          return {
            rule: rule.id,
            level: rule.level,
            lines: { first: line, last: line },
            span: { start, end: start + word.length },
            message: `"${word}": ${rule.message}`,
          };
        });
      }),
    );
  };
}

/** Longest words first, so "as expected" wins over "as" when both are listed. */
function toWordPattern(words: string): RegExp | undefined {
  const listed = words.split(',').map((word) => word.trim());
  const nonEmpty = listed.filter((word) => word !== '');
  if (nonEmpty.length === 0) return undefined;
  const escaped = nonEmpty.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const longestFirst = escaped.toSorted((a, b) => b.length - a.length);
  const alternatives = longestFirst.join('|');

  return new RegExp(`(?<![\\p{L}\\p{N}_])(?:${alternatives})(?![\\p{L}\\p{N}_])`, 'giu');
}
