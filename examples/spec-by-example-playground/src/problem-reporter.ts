import type { ParseSpec, SpecAst } from '@computerwwwizards/spec-by-example-parser';

export type ReportProblems = (specText: string) => string;

type Unrecognized = SpecAst['unrecognized'];

/**
 * Reports everything the parser could not read. It looks only at the AST, so
 * it works with any reader and any list of rules.
 */
export function createProblemReporter(parseSpec: ParseSpec): ReportProblems {
  return (specText) => {
    const ast = parseSpec(specText);

    return describeProblems(ast);
  };
}

/** The same report for an AST already parsed, whichever reader produced it. */
export function describeProblems({ scenarios, unrecognized }: SpecAst): string {
  const lastLine = unrecognized.at(-1)?.line ?? 0;
  const gutterWidth = String(lastLine).length;
  const runs = groupConsecutiveLines(unrecognized);
  const lineProblems = runs.map((run) => describeRun(run, gutterWidth));
  const scenarioProblems = scenarios.length === 0 ? ['no scenarios found'] : [];
  const problems = [...lineProblems, ...scenarioProblems];
  const noun = problems.length === 1 ? 'problem' : 'problems';
  const heading = `${problems.length} ${noun}`;

  return [heading, ...problems].join('\n\n');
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

function describeRun(run: Unrecognized, gutterWidth: number): string {
  const firstLine = run[0]?.line;
  const heading = `line ${firstLine}: no rule recognizes this`;
  const quotedLines = run.map(({ line, text }) => {
    const lineNumber = String(line).padStart(gutterWidth);

    return `  ${lineNumber} | ${text}`;
  });

  return [heading, ...quotedLines].join('\n');
}
