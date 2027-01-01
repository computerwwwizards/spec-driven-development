import { createMarkdownItReader } from '@computerwwwizards/spec-by-example-readers/markdown-it';
import { Contrast } from 'lucide-react';
import { useDeferredValue, useMemo, useState } from 'react';
import { AstTree } from './components/AstTree.tsx';
import { ParserRules, RulesPane, type RuleRow } from './components/RulesPane.tsx';
import { SpecEditor } from './components/SpecEditor.tsx';
import { createPresets, type Preset } from './presets.ts';
import { createRuleParser, defaultRuleSpecs } from './rule-specs.ts';
import { useCopied } from './use-copied.ts';
import { useTheme } from './use-theme.ts';

export function App() {
  const [presets] = useState(createPresets);
  const [initialPreset] = useState(() => readInitialPreset(presets));
  const [read] = useState(createMarkdownItReader);
  const [startingRows] = useState(createStartingRows);
  const [preset, setPreset] = useState<Preset>(initialPreset);
  const [specText, setSpecText] = useState(initialPreset.specText);
  const [ruleRows, setRuleRows] = useState(startingRows);
  const { theme, toggleTheme } = useTheme();
  const { copied, copy } = useCopied();

  const parse = useMemo(() => {
    const ruleSpecs = ruleRows.map(({ spec }) => spec);

    return createRuleParser({ ruleSpecs, read });
  }, [ruleRows, read]);
  const deferredText = useDeferredValue(specText);
  const { ast, coverage } = useMemo(() => parse(deferredText), [parse, deferredText]);
  const unrecognizedLines = new Set(ast.unrecognized.map(({ line }) => line));
  const isBlank = specText.trim() === '';

  const choosePreset = (id: string) => {
    const next = presets.find((each) => each.id === id);
    if (!next) return;
    setPreset(next);
    setSpecText(next.specText);
  };

  const copyAst = () => {
    const json = JSON.stringify(ast, null, 2);
    copy(json);
  };

  return (
    <div className="box-border flex min-h-dvh flex-wrap items-stretch bg-page text-ink min-[980px]:h-dvh min-[980px]:overflow-auto">
      <RulesPane title="Parser rules" changed={!sameRules(ruleRows, startingRows)} onReset={() => setRuleRows(startingRows)}>
        <ParserRules rows={ruleRows} coverage={coverage} onChange={setRuleRows} />
      </RulesPane>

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
            <SpecEditor value={specText} onChange={setSpecText} unrecognizedLines={unrecognizedLines} />
          </div>
        </section>

        <section aria-label="AST" className="flex min-w-0 flex-col">
          <div className="pane-head pr-2 pl-4">
            <h2 className="m-0 text-[14.4px] font-semibold">AST</h2>
            <div className="flex items-center">
              <button type="button" onClick={copyAst} className="min-h-11 cursor-pointer border-0 bg-transparent px-2.5 font-[inherit] text-[14.4px] text-ink">
                {copied ? 'Copied' : 'Copy JSON'}
              </button>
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
              {isBlank ? (
                <p className="mt-[120px] text-center text-soft">The AST appears here as you write.</p>
              ) : (
                <AstTree key={preset.id} ast={ast} />
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

function createStartingRows(): RuleRow[] {
  return defaultRuleSpecs().map((spec) => ({ id: crypto.randomUUID(), spec }));
}

/** Compares what the rules say, so a rule edited back to its start counts as unchanged. */
function sameRules(rules: RuleRow[], starting: RuleRow[]): boolean {
  return JSON.stringify(rules) === JSON.stringify(starting);
}

/** Lets a link open an example directly, e.g. `?preset=refunds`. */
function readInitialPreset(presets: Preset[]): Preset {
  const params = new URLSearchParams(window.location.search);
  const presetId = params.get('preset');
  const [firstPreset] = presets;
  const found = presets.find((each) => each.id === presetId) ?? firstPreset;
  if (!found) throw new Error('The playground has no examples');

  return found;
}
