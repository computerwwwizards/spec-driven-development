import {
  concept,
  createSpecParser,
  data,
  description,
  loop,
  scenario,
  steps,
  title,
  type SpecAst,
  type SpecReader,
  type SpecRule,
  type StepsOptions,
} from '@computerwwwizards/spec-by-example-parser';

/** A parser rule written as data, so a form can edit it and no one writes code. */
export type RuleSpec =
  | { kind: 'title' }
  | { kind: 'description' }
  | { kind: 'concept'; under: string }
  | { kind: 'scenario'; under: string }
  | ({ kind: 'steps' } & StepsOptions)
  | { kind: 'loop'; table: string }
  | { kind: 'data'; table: string };

export type RuleKind = RuleSpec['kind'];

export type CoveredParse = {
  ast: SpecAst;
  /** How many spec lines each rule reads, in the order of the rule specs. */
  coverage: number[];
};

export type RuleParser = (specText: string) => CoveredParse;

export function defaultRuleSpecs(): RuleSpec[] {
  return [
    { kind: 'title' },
    { kind: 'description' },
    { kind: 'concept', under: 'Concepts' },
    { kind: 'scenario', under: 'Scenarios' },
    { kind: 'steps', list: 'ordered', mode: 'sequential' },
    { kind: 'steps', list: 'unordered', mode: 'concurrent' },
    { kind: 'loop', table: 'Loop' },
    { kind: 'data', table: 'Data' },
  ];
}

export function newRuleSpec(kind: RuleKind): RuleSpec {
  const fresh: { [Kind in RuleKind]: Extract<RuleSpec, { kind: Kind }> } = {
    title: { kind: 'title' },
    description: { kind: 'description' },
    concept: { kind: 'concept', under: '' },
    scenario: { kind: 'scenario', under: '' },
    steps: { kind: 'steps', list: 'ordered', mode: 'sequential' },
    loop: { kind: 'loop', table: '' },
    data: { kind: 'data', table: '' },
  };

  return fresh[kind];
}

/**
 * The parser reports only the lines no rule reads, so each rule is wrapped to
 * record the lines of the nodes it claims. A claim can be undone when the
 * parser turns a part down and asks the next rule, so the last claim of a line
 * wins and lines that end up unrecognized count for no rule.
 */
export function createRuleParser({ ruleSpecs, read }: { ruleSpecs: RuleSpec[]; read: SpecReader }): RuleParser {
  return (specText) => {
    const claimedBy = new Map<number, number>();
    const claimLines = (rule: SpecRule, ruleIndex: number): SpecRule => (visit) => {
      const part = rule(visit);
      if (part) for (const line of visit.node.lines) claimedBy.set(line, ruleIndex);

      return part;
    };
    const rules = ruleSpecs.map(toSpecRule);
    const claimingRules = rules.map(claimLines);
    const parseSpec = createSpecParser({ rules: claimingRules, read });
    const ast = parseSpec(specText);
    const unrecognized = new Set(ast.unrecognized.map(({ line }) => line));
    const sourceLines = specText.split(/\r\n?|\n/);
    const coverage = ruleSpecs.map(() => 0);

    for (const [line, ruleIndex] of claimedBy) {
      const text = sourceLines[line - 1] ?? '';
      const isRead = text.trim() !== '' && !unrecognized.has(line);
      if (isRead) coverage[ruleIndex] = (coverage[ruleIndex] ?? 0) + 1;
    }

    return { ast, coverage };
  };
}

function toSpecRule(ruleSpec: RuleSpec): SpecRule {
  switch (ruleSpec.kind) {
    case 'title':
      return title();
    case 'description':
      return description();
    case 'concept':
      return concept({ under: ruleSpec.under });
    case 'scenario':
      return scenario({ under: ruleSpec.under });
    case 'steps':
      return steps({ list: ruleSpec.list, mode: ruleSpec.mode });
    case 'loop':
      return loop({ table: ruleSpec.table });
    case 'data':
      return data({ table: ruleSpec.table });
  }
}
