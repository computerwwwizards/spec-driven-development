import {
  concept,
  createSpecParser,
  defaultSpecRules,
  description,
  loop,
  scenario,
  steps,
  title,
  type ParseSpec,
  type SpecRule,
} from '@computerwwwizards/spec-by-example-parser';
import { createMarkdownItReader } from '@computerwwwizards/spec-by-example-readers/markdown-it';
import draftSpec from './specs/free-shipping-draft.spec.md?raw';
import freeShippingSpec from './specs/free-shipping.spec.md?raw';
import refundsSpec from './specs/refunds.spec.md?raw';
import shippingRatesSpec from './specs/shipping-rates.spec.md?raw';

export type PresetId = 'shipping-rates' | 'free-shipping' | 'refunds' | 'free-shipping-draft' | 'empty';

export type Preset = {
  id: PresetId;
  fileName: string;
  label: string;
  summary: string;
  specText: string;
  /** What the rules look like in the caller's code, shown as written in the RFC. */
  ruleSources: string[];
  /** Kept apart from `parseSpec` so another reader can parse with the same rules. */
  rules: SpecRule[];
  parseSpec: ParseSpec;
};

type RuleEntry = [source: string, rule: SpecRule];

export function createPresets(): Preset[] {
  const shippingRules: RuleEntry[] = [
    ['title()', title()],
    ['description()', description()],
    ["scenario({ under: 'Scenarios' })", scenario({ under: 'Scenarios' })],
    ["steps({ list: 'ordered', mode: 'sequential' })", steps({ list: 'ordered', mode: 'sequential' })],
    ["loop({ table: 'Loop' })", loop({ table: 'Loop' })],
  ];
  const refundsRules: RuleEntry[] = [
    ['title()', title()],
    ['description()', description()],
    ["concept({ under: 'Concepts' })", concept({ under: 'Concepts' })],
    ["scenario({ under: 'Scenarios' })", scenario({ under: 'Scenarios' })],
    ["steps({ list: 'ordered', mode: 'sequential' })", steps({ list: 'ordered', mode: 'sequential' })],
  ];
  const ratesRules: RuleEntry[] = [
    ['title()', title()],
    ['description()', description()],
    ["concept({ under: 'Concepts' })", concept({ under: 'Concepts' })],
    ["scenario({ under: 'Scenarios' })", scenario({ under: 'Scenarios' })],
    ["steps({ list: 'ordered', mode: 'sequential' })", steps({ list: 'ordered', mode: 'sequential' })],
    ["loop({ table: 'Loop' })", loop({ table: 'Loop' })],
  ];
  const read = createMarkdownItReader();
  const packageRules = defaultSpecRules();
  const defaultRules = packageRules.map((rule): RuleEntry => ['...defaultSpecRules()', rule]);

  const toPreset = (
    fields: Omit<Preset, 'ruleSources' | 'rules' | 'parseSpec'>,
    entries: RuleEntry[],
  ): Preset => {
    const uniqueSources = new Set(entries.map(([source]) => source));
    const rules = entries.map(([, rule]) => rule);
    const parseSpec = createSpecParser({ rules, read });

    return { ...fields, ruleSources: [...uniqueSources], rules, parseSpec };
  };

  return [
    toPreset(
      {
        id: 'shipping-rates',
        fileName: 'shipping-rates.spec.md',
        label: 'Shipping rates',
        summary: '272 lines · 5 concepts, 20 scenarios, 13 loops',
        specText: shippingRatesSpec,
      },
      ratesRules,
    ),
    toPreset(
      {
        id: 'free-shipping',
        fileName: 'free-shipping.spec.md',
        label: 'Free shipping',
        summary: 'RFC example 1 · a clean spec with a loop table',
        specText: freeShippingSpec,
      },
      shippingRules,
    ),
    toPreset(
      {
        id: 'refunds',
        fileName: 'refunds.spec.md',
        label: 'Refunds',
        summary: 'RFC example 2 · concepts, read as a stream',
        specText: refundsSpec,
      },
      refundsRules,
    ),
    toPreset(
      {
        id: 'free-shipping-draft',
        fileName: 'free-shipping-draft.spec.md',
        label: 'Free shipping (draft)',
        summary: 'RFC example 3 · four problems to debug',
        specText: draftSpec,
      },
      shippingRules,
    ),
    toPreset(
      {
        id: 'empty',
        fileName: 'untitled.spec.md',
        label: 'Empty spec',
        summary: 'Start from scratch with the default rules',
        specText: '',
      },
      defaultRules,
    ),
  ];
}
