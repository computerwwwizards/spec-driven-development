import type { ParseSpec, SpecAst } from '@computerwwwizards/spec-by-example-parser';

export type FindingLevel = 'error' | 'warning' | 'suggestion';

export type Finding = {
  /** The check that found it, so a rule's findings can be counted. */
  rule: string;
  level: FindingLevel;
  lines?: { first: number; last: number };
  /** Where the finding sits on its first line, as character offsets. */
  span?: { start: number; end: number };
  message: string;
};

/** Checks the wording of a spec. A word list today; any linter with this shape plugs in. */
export type Linter = (specText: string) => Finding[];

export type ReportProblems = (specText: string) => string;

type Unrecognized = SpecAst['unrecognized'];

/**
 * Looks only at the AST and the text, so it works with any reader and any
 * list of rules, and the parser knows nothing about it.
 */
export function findProblems({ ast, specText, lint }: { ast: SpecAst; specText: string; lint: Linter }): Finding[] {
  const runs = groupConsecutiveLines(ast.unrecognized);
  const unreadRuns = runs.map(toUnrecognizedFinding);
  const noScenarios: Finding[] =
    ast.scenarios.length === 0 ? [{ rule: 'no-scenarios', level: 'error', message: 'no scenarios found' }] : [];
  const wording = lint(specText);
  const findings = [...unreadRuns, ...wording, ...noScenarios];

  return findings.toSorted(byPosition);
}

/** Prints the problems as the RFC shows them. */
export function createProblemReporter(parseSpec: ParseSpec): ReportProblems {
  const noLint: Linter = () => [];

  return (specText) => {
    const ast = parseSpec(specText);
    const findings = findProblems({ ast, specText, lint: noLint });
    const sourceLines = specText.split(/\r\n?|\n/);
    const lastLine = findings.findLast(({ lines }) => lines)?.lines?.last ?? 0;
    const gutterWidth = String(lastLine).length;
    const printed = findings.map((finding) => printFinding(finding, sourceLines, gutterWidth));
    const noun = findings.length === 1 ? 'problem' : 'problems';
    const heading = `${findings.length} ${noun}`;

    return [heading, ...printed].join('\n\n');
  };
}

/** Consecutive lines are one problem: a table that no rule reads is one mistake, not four. */
function groupConsecutiveLines(unrecognized: Unrecognized): Unrecognized[] {
  const runs: Unrecognized[] = [];

  for (const each of unrecognized) {
    const currentRun = runs.at(-1);
    const previous = currentRun?.at(-1);
    const continuesRun = currentRun && previous && each.line === previous.line + 1;
    if (continuesRun) currentRun.push(each);
    else runs.push([each]);
  }

  return runs;
}

function toUnrecognizedFinding(run: Unrecognized): Finding {
  const first = run[0]?.line ?? 0;
  const last = run.at(-1)?.line ?? first;

  return { rule: 'unrecognized', level: 'error', lines: { first, last }, message: 'no rule recognizes this' };
}

function byPosition(a: Finding, b: Finding): number {
  const lineA = a.lines?.first ?? Number.POSITIVE_INFINITY;
  const lineB = b.lines?.first ?? Number.POSITIVE_INFINITY;
  const startA = a.span?.start ?? 0;
  const startB = b.span?.start ?? 0;

  return lineA - lineB || startA - startB;
}

function printFinding({ lines, message }: Finding, sourceLines: string[], gutterWidth: number): string {
  if (!lines) return message;
  const quoted = sourceLines.slice(lines.first - 1, lines.last).map((text, index) => {
    const lineNumber = String(lines.first + index).padStart(gutterWidth);

    return `  ${lineNumber} | ${text}`;
  });

  return [`line ${lines.first}: ${message}`, ...quoted].join('\n');
}
