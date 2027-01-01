import { createMarkdownItReader } from '@computerwwwizards/spec-by-example-readers/markdown-it';
import { describe, expect, it } from 'vitest';
import { createRuleParser, defaultRuleSpecs, type RuleSpec } from './rule-specs.ts';
import freeShippingSpec from './specs/free-shipping.spec.md?raw';

const parseWith = (ruleSpecs: RuleSpec[], specText: string) => {
  const read = createMarkdownItReader();
  const parse = createRuleParser({ ruleSpecs, read });

  return parse(specText);
};

const replaceRule = (ruleSpecs: RuleSpec[], kind: RuleSpec['kind'], next: RuleSpec) =>
  ruleSpecs.map((each) => (each.kind === kind ? next : each));

const unrecognizedLineNumbers = (ruleSpecs: RuleSpec[], specText: string) => {
  const { ast } = parseWith(ruleSpecs, specText);

  return ast.unrecognized.map(({ line }) => line);
};

describe('a section name', () => {
  it('renamed to Cases leaves the Scenarios section unrecognized', () => {
    const cases: RuleSpec = { kind: 'scenario', under: 'Cases' };
    const ruleSpecs = replaceRule(defaultRuleSpecs(), 'scenario', cases);
    const { ast } = parseWith(ruleSpecs, freeShippingSpec);

    expect(ast.scenarios).toEqual([]);
    expect(ast.unrecognized.map(({ line }) => line)).toEqual([5, 7, 9, 10, 11, 12, 14, 16, 17]);
  });

  it('renamed to Cases reads the scenario again once the spec says Cases', () => {
    const cases: RuleSpec = { kind: 'scenario', under: 'Cases' };
    const ruleSpecs = replaceRule(defaultRuleSpecs(), 'scenario', cases);
    const specWithCases = freeShippingSpec.replace('## Scenarios', '## Cases');
    const { ast } = parseWith(ruleSpecs, specWithCases);
    const scenarioNames = ast.scenarios.map(({ name }) => name);

    expect(scenarioNames).toEqual(['Shipping cost by order total']);
    expect(ast.unrecognized).toEqual([]);
  });
});

describe('the loop rule', () => {
  it('removed sends the table and its caption to unrecognized', () => {
    const withoutLoop = defaultRuleSpecs().filter(({ kind }) => kind !== 'loop');

    expect(unrecognizedLineNumbers(withoutLoop, freeShippingSpec)).toEqual([9, 10, 11, 12, 14]);
  });

  it('with another caption label reads only tables captioned with it', () => {
    const orders: RuleSpec = { kind: 'loop', table: 'Orders' };
    const ruleSpecs = replaceRule(defaultRuleSpecs(), 'loop', orders);
    const specWithOrders = freeShippingSpec.replace(': Loop: orders', ': Orders: orders');

    expect(unrecognizedLineNumbers(ruleSpecs, freeShippingSpec)).toEqual([9, 10, 11, 12, 14]);
    expect(unrecognizedLineNumbers(ruleSpecs, specWithOrders)).toEqual([]);
  });
});

describe('the steps rule', () => {
  it('set to run at once gives the scenario a concurrent body', () => {
    const atOnce: RuleSpec[] = [
      { kind: 'title' },
      { kind: 'scenario', under: 'Scenarios' },
      { kind: 'steps', list: 'ordered', mode: 'concurrent' },
    ];
    const { ast } = parseWith(atOnce, '# T\n\n## Scenarios\n\n### S\n\n1. one\n2. two');

    expect(ast.scenarios[0]?.body.mode).toBe('concurrent');
  });

  it('set to bullets reads a bulleted list and no longer a numbered one', () => {
    const bullets: RuleSpec[] = [
      { kind: 'title' },
      { kind: 'scenario', under: 'Scenarios' },
      { kind: 'steps', list: 'unordered', mode: 'sequential' },
    ];
    const numbered = parseWith(bullets, '# T\n\n## Scenarios\n\n### S\n\n1. one\n2. two');
    const bulleted = parseWith(bullets, '# T\n\n## Scenarios\n\n### S\n\n* one\n* two');

    expect(numbered.ast.scenarios).toEqual([]);
    expect(bulleted.ast.scenarios[0]?.body).toEqual({
      mode: 'sequential',
      steps: [{ text: [{ kind: 'text', value: 'one' }] }, { text: [{ kind: 'text', value: 'two' }] }],
    });
  });
});

describe('coverage', () => {
  it('counts the spec lines each rule reads', () => {
    const { coverage } = parseWith(defaultRuleSpecs(), freeShippingSpec);
    const byKind = defaultRuleSpecs().map(({ kind }, index) => [kind, coverage[index]]);

    expect(byKind).toEqual([
      ['title', 1],
      ['description', 1],
      ['concept', 0],
      ['scenario', 2],
      ['steps', 2],
      ['steps', 0],
      ['loop', 5],
      ['data', 0],
    ]);
  });

  it('is zero for a section name the spec does not use', () => {
    const cases: RuleSpec = { kind: 'scenario', under: 'Cases' };
    const ruleSpecs = replaceRule(defaultRuleSpecs(), 'scenario', cases);
    const { coverage } = parseWith(ruleSpecs, freeShippingSpec);
    const scenarioIndex = ruleSpecs.indexOf(cases);

    expect(coverage[scenarioIndex]).toBe(0);
  });

  it('does not count lines a rule read inside a part that was turned down', () => {
    const twoTitles: RuleSpec[] = [{ kind: 'title' }, { kind: 'title' }];
    const { coverage } = parseWith(twoTitles, '# First\n\n# Second');

    expect(coverage).toEqual([1, 0]);
  });
});
