import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import type { FindingLevel } from '../report/problem-report.ts';
import type { WordRule } from '../report/word-linter.ts';
import { newRuleSpec, type RuleKind, type RuleSpec } from '../rule-specs.ts';

export type RuleRow = { id: string; spec: RuleSpec };

type RulesPaneProps = {
  title: string;
  changed: boolean;
  onReset: () => void;
  children: ReactNode;
};

export function RulesPane({ title, changed, onReset, children }: RulesPaneProps) {
  return (
    <section
      aria-label="Rules"
      className="order-2 flex min-w-0 flex-[1_1_340px] flex-col border-r bg-side [--pane-height:840px] min-[980px]:order-none min-[980px]:[--pane-height:480px]"
    >
      <div className="pane-head px-4">
        <h2 className="m-0 text-[13.6px] font-semibold tracking-[0.5px] text-accent uppercase">{title}</h2>
        {changed && (
          <button
            type="button"
            onClick={onReset}
            className="min-h-11 cursor-pointer border-0 bg-transparent px-2 font-[inherit] text-[14.4px] text-ink underline"
          >
            Reset
          </button>
        )}
      </div>
      <div className="pane-body">
        <div className="pane-scroll box-border flex flex-col gap-2 p-3">{children}</div>
      </div>
    </section>
  );
}

type ParserRulesProps = {
  rows: RuleRow[];
  coverage: number[];
  onChange: (rows: RuleRow[]) => void;
};

export function ParserRules({ rows, coverage, onChange }: ParserRulesProps) {
  const update = (id: string, spec: RuleSpec) => onChange(rows.map((row) => (row.id === id ? { id, spec } : row)));
  const remove = (id: string) => onChange(rows.filter((row) => row.id !== id));
  const add = (value: string) => {
    const kind = ruleKinds().find((each) => each === value);
    if (!kind) return;
    const spec = newRuleSpec(kind);
    const id = crypto.randomUUID();
    onChange([...rows, { id, spec }]);
  };

  return (
    <>
      {rows.map(({ id, spec }, index) => {
        const lines = coverage[index] ?? 0;
        const reads = lines === 0 ? 'no lines' : `${lines} ${lines === 1 ? 'line' : 'lines'}`;
        const { name, hint } = describeKind(spec.kind);

        return (
          <RuleCard
            key={id}
            name={name}
            hint={hint}
            count={reads}
            isEmpty={lines === 0}
            onRemove={() => remove(id)}
          >
            <RuleInputs spec={spec} onChange={(next) => update(id, next)} />
          </RuleCard>
        );
      })}
      <select
        aria-label="Add a parser rule"
        value=""
        onChange={(event) => add(event.target.value)}
        className="control flex-none"
      >
        <option value="">Add a rule</option>
        {ruleKinds().map((kind) => (
          <option key={kind} value={kind}>
            {describeKind(kind).name}
          </option>
        ))}
      </select>
    </>
  );
}

function RuleInputs({ spec, onChange }: { spec: RuleSpec; onChange: (spec: RuleSpec) => void }) {
  switch (spec.kind) {
    case 'title':
    case 'description':
      return null;
    case 'concept':
    case 'scenario':
      return (
        <LabeledField label="Section">
          <input type="text" value={spec.under} onChange={(event) => onChange({ ...spec, under: event.target.value })} className="control" />
        </LabeledField>
      );
    case 'loop':
    case 'data':
      return (
        <LabeledField label="Caption">
          <input type="text" value={spec.table} onChange={(event) => onChange({ ...spec, table: event.target.value })} className="control" />
        </LabeledField>
      );
    case 'steps':
      return (
        <div className="grid grid-cols-2 gap-2 pr-2 pb-2.5">
          <select
            aria-label="List style"
            value={spec.list}
            onChange={(event) => onChange({ ...spec, list: event.target.value === 'unordered' ? 'unordered' : 'ordered' })}
            className="control"
          >
            <option value="ordered">1. 2. 3.</option>
            <option value="unordered">* * *</option>
          </select>
          <select
            aria-label="How the steps run"
            value={spec.mode}
            onChange={(event) => onChange({ ...spec, mode: event.target.value === 'concurrent' ? 'concurrent' : 'sequential' })}
            className="control"
          >
            <option value="sequential">in order</option>
            <option value="concurrent">at once</option>
          </select>
        </div>
      );
  }
}

type ReportRulesProps = {
  wordRules: WordRule[];
  foundByRule: ReadonlyMap<string, number>;
  onChange: (wordRules: WordRule[]) => void;
};

export function ReportRules({ wordRules, foundByRule, onChange }: ReportRulesProps) {
  const update = (id: string, change: Partial<WordRule>) =>
    onChange(wordRules.map((rule) => (rule.id === id ? { ...rule, ...change } : rule)));
  const remove = (id: string) => onChange(wordRules.filter((rule) => rule.id !== id));
  const add = () => {
    const id = crypto.randomUUID();
    onChange([...wordRules, { id, words: '', message: '', level: 'warning' }]);
  };

  return (
    <>
      {wordRules.map((rule, index) => {
        const found = foundByRule.get(rule.id) ?? 0;

        return (
          <RuleCard
            key={rule.id}
            name="Words to avoid"
            count={found === 0 ? 'none found' : `${found} found`}
            isEmpty={found === 0}
            removeLabel={`Remove rule ${index + 1}`}
            onRemove={() => remove(rule.id)}
          >
            <div className="flex flex-col gap-2 pr-2 pb-2.5">
              <LabeledField label="Words" padded={false}>
                <input type="text" value={rule.words} onChange={(event) => update(rule.id, { words: event.target.value })} className="control" />
              </LabeledField>
              <LabeledField label="Message" padded={false}>
                <input type="text" value={rule.message} onChange={(event) => update(rule.id, { message: event.target.value })} className="control" />
              </LabeledField>
              <LabeledField label="Level" padded={false}>
                <select value={rule.level} onChange={(event) => update(rule.id, { level: toLevel(event.target.value) })} className="control">
                  <option value="error">Error</option>
                  <option value="warning">Warning</option>
                  <option value="suggestion">Suggestion</option>
                </select>
              </LabeledField>
            </div>
          </RuleCard>
        );
      })}
      <button type="button" onClick={add} className="control flex-none cursor-pointer text-left">
        Add a rule
      </button>
    </>
  );
}

type RuleCardProps = {
  name: string;
  hint?: string;
  count: string;
  isEmpty: boolean;
  removeLabel?: string;
  onRemove: () => void;
  children: ReactNode;
};

function RuleCard({ name, hint, count, isEmpty, removeLabel = `Remove ${name}`, onRemove, children }: RuleCardProps) {
  return (
    <div className="flex-none rounded-md border bg-item py-0.5 pr-1 pl-3">
      <div className="flex min-h-11 items-center gap-2">
        <span className="min-w-0 flex-1">
          <span className="font-medium">{name}</span> {hint && <span className="text-[13.6px] text-soft">{hint}</span>}
        </span>
        <span className={`text-[13px] ${isEmpty ? 'text-soft' : 'text-ink'}`}>{count}</span>
        <button
          type="button"
          aria-label={removeLabel}
          onClick={onRemove}
          className="flex size-11 flex-none cursor-pointer items-center justify-center border-0 bg-transparent text-soft"
        >
          <X aria-hidden className="size-3.5" />
        </button>
      </div>
      {children}
    </div>
  );
}

function LabeledField({ label, padded = true, children }: { label: string; padded?: boolean; children: ReactNode }) {
  return (
    <label className={`grid grid-cols-[76px_minmax(0,1fr)] items-center gap-2 ${padded ? 'pr-2 pb-2.5' : ''}`}>
      <span className="text-[14.4px] text-soft">{label}</span>
      {children}
    </label>
  );
}

function describeKind(kind: RuleKind): { name: string; hint?: string } {
  const kinds: Record<RuleKind, { name: string; hint?: string }> = {
    title: { name: 'Title', hint: 'the # line' },
    description: { name: 'Description', hint: 'text under the title' },
    concept: { name: 'Concepts' },
    scenario: { name: 'Scenarios' },
    steps: { name: 'Steps' },
    loop: { name: 'Loop table' },
    data: { name: 'Data table' },
  };

  return kinds[kind];
}

function ruleKinds(): RuleKind[] {
  return ['title', 'description', 'concept', 'scenario', 'steps', 'loop', 'data'];
}

function toLevel(value: string): FindingLevel {
  return value === 'error' || value === 'suggestion' ? value : 'warning';
}
