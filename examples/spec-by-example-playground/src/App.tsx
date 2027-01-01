import { createMarkdownItReader } from '@computerwwwizards/spec-by-example-readers/markdown-it';
import { Contrast } from 'lucide-react';
import { useDeferredValue, useMemo, useState } from 'react';
import { AstTree } from './components/AstTree.tsx';
import { FindingList } from './components/FindingList.tsx';
import { ParserRules, ReportRules, RulesPane, type RuleRow } from './components/RulesPane.tsx';
import { SpecEditor } from './components/SpecEditor.tsx';
import { createPresets, startingWordRules, type Preset } from './presets.ts';
import { findProblems } from './report/problem-report.ts';
import { createWordLinter, type WordRule } from './report/word-linter.ts';
import { createRuleParser, defaultRuleSpecs } from './rule-specs.ts';
import { useCopied } from './use-copied.ts';
import { useTheme } from './use-theme.ts';

type ResultTab = 'ast' | 'report';

export function App() {
  const [presets] = useState(createPresets);
  const [initial] = useState(() => readInitialState(presets));
  const [read] = useState(createMarkdownItReader);
  const [startingRows] = useState(createStartingRows);
  const [startingWords] = useState(startingWordRules);
  const [preset, setPreset] = useState<Preset>(initial.preset);
  const [specText, setSpecText] = useState(initial.preset.specText);
  const [ruleRows, setRuleRows] = useState(startingRows);
  const [wordRules, setWordRules] = useState(startingWords);
  const [tab, setTab] = useState<ResultTab>(initial.tab);
  const [picked, setPicked] = useState<number>();
  const { theme, toggleTheme } = useTheme();
  const { copied, copy } = useCopied();

  const parse = useMemo(() => {
    const ruleSpecs = ruleRows.map(({ spec }) => spec);

    return createRuleParser({ ruleSpecs, read });
  }, [ruleRows, read]);
  const lint = useMemo(() => createWordLinter(wordRules), [wordRules]);
  const deferredText = useDeferredValue(specText);
  const { ast, coverage } = useMemo(() => parse(deferredText), [parse, deferredText]);
  const findings = useMemo(() => findProblems({ ast, specText: deferredText, lint }), [ast, deferredText, lint]);
  const unrecognizedLines = new Set(ast.unrecognized.map(({ line }) => line));
  const foundByRule = countByRule(findings);
  const isAst = tab === 'ast';
  const isBlank = specText.trim() === '';
  const pickedFinding = picked === undefined ? undefined : findings[picked];
  const message = emptyMessage({ isAst, isBlank, findingCount: findings.length });

  const choosePreset = (id: string) => {
    const next = presets.find((each) => each.id === id);
    if (!next) return;
    setPreset(next);
    setSpecText(next.specText);
    setPicked(undefined);
  };

  const writeSpec = (text: string) => {
    setSpecText(text);
    setPicked(undefined);
  };

  const showTab = (next: ResultTab) => {
    setTab(next);
    setPicked(undefined);
  };

  const changeWordRules = (next: WordRule[]) => {
    setWordRules(next);
    setPicked(undefined);
  };

  const copyAst = () => {
    const json = JSON.stringify(ast, null, 2);
    copy(json);
  };

  return (
    <div className="box-border flex min-h-dvh flex-wrap items-stretch bg-page text-ink min-[980px]:h-dvh min-[980px]:overflow-auto">
      {isAst ? (
        <RulesPane title="Parser rules" changed={!sameRules(ruleRows, startingRows)} onReset={() => setRuleRows(startingRows)}>
          <ParserRules rows={ruleRows} coverage={coverage} onChange={setRuleRows} />
        </RulesPane>
      ) : (
        <RulesPane title="Report rules" changed={!sameRules(wordRules, startingWords)} onReset={() => changeWordRules(startingWords)}>
          <ReportRules wordRules={wordRules} foundByRule={foundByRule} onChange={changeWordRules} />
        </RulesPane>
      )}

      <main className="order-1 grid min-w-0 flex-[999_1_640px] grid-cols-[repeat(auto-fit,minmax(min(380px,100%),1fr))]">
        <section aria-label="Spec" className="flex min-w-0 flex-col border-r [--pane-height:420px] min-[980px]:[--pane-height:480px]">
          <div className="pane-head px-4">
            <h1 className="m-0 text-[14.4px] font-semibold">Spec</h1>
            <select aria-label="Example" value={preset.id} onChange={(event) => choosePreset(event.target.value)} className="control max-w-[250px]">
              {presets.map((each) => (
                <option key={each.id} value={each.id}>
                  {each.label}
                </option>
              ))}
            </select>
          </div>
          <div className="pane-body">
            <SpecEditor
              value={specText}
              onChange={writeSpec}
              unrecognizedLines={unrecognizedLines}
              findings={isAst ? [] : findings}
              highlight={pickedFinding?.lines}
            />
          </div>
        </section>

        <section aria-label="Result" className="flex min-w-0 flex-col">
          <div className="pane-head items-stretch pr-2">
            <div className="flex">
              <TabButton label="AST" pressed={isAst} onClick={() => showTab('ast')} />
              <TabButton label="Report" pressed={!isAst} onClick={() => showTab('report')} />
            </div>
            <div className="flex items-center">
              {isAst && (
                <button type="button" onClick={copyAst} className="min-h-11 cursor-pointer border-0 bg-transparent px-2.5 font-[inherit] text-[14.4px] text-ink">
                  {copied ? 'Copied' : 'Copy JSON'}
                </button>
              )}
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Use the light theme' : 'Use the dark theme'}
                className="flex size-11 cursor-pointer items-center justify-center border-0 bg-transparent text-ink"
              >
                <Contrast aria-hidden className="size-4" />
              </button>
            </div>
          </div>
          <div className="pane-body">
            <div className="pane-scroll box-border px-4 py-3">
              {message ? (
                <p className="mt-[120px] text-center text-soft">{message}</p>
              ) : isAst ? (
                <AstTree key={preset.id} ast={ast} />
              ) : (
                <FindingList findings={findings} picked={picked} onPick={setPicked} />
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

function TabButton({ label, pressed, onClick }: { label: string; pressed: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`cursor-pointer border-0 border-b-2 px-5 font-[inherit] text-[14.4px] ${pressed ? 'border-accent bg-on text-ink' : 'border-transparent bg-transparent text-soft'}`}
    >
      {label}
    </button>
  );
}

function createStartingRows(): RuleRow[] {
  return defaultRuleSpecs().map((spec) => ({ id: crypto.randomUUID(), spec }));
}

/** Compares what the rules say, so a rule edited back to its start counts as unchanged. */
function sameRules<Rule>(rules: Rule[], starting: Rule[]): boolean {
  return JSON.stringify(rules) === JSON.stringify(starting);
}

function countByRule(findings: { rule: string }[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const { rule } of findings) counts.set(rule, (counts.get(rule) ?? 0) + 1);

  return counts;
}

function emptyMessage({ isAst, isBlank, findingCount }: { isAst: boolean; isBlank: boolean; findingCount: number }): string {
  if (isAst && isBlank) return 'The AST appears here as you write.';
  if (!isAst && findingCount === 0) return 'Nothing to report.';

  return '';
}

/** Lets a link open an example or the report directly, e.g. `?preset=refunds&tab=report`. */
function readInitialState(presets: Preset[]): { preset: Preset; tab: ResultTab } {
  const params = new URLSearchParams(window.location.search);
  const presetId = params.get('preset');
  const [firstPreset] = presets;
  const found = presets.find((each) => each.id === presetId) ?? firstPreset;
  if (!found) throw new Error('The playground has no examples');
  const tab: ResultTab = params.get('tab') === 'report' ? 'report' : 'ast';

  return { preset: found, tab };
}
