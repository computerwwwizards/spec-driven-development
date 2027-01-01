import { Braces, ChevronsUpDown, FileText, Moon, Sun } from 'lucide-react';
import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { AstView } from './components/AstView.tsx';
import { ProblemsView } from './components/ProblemsView.tsx';
import { RulesView } from './components/RulesView.tsx';
import { SpecEditor, type SpecEditorHandle } from './components/SpecEditor.tsx';
import { Badge, IconButton, Panel, SegmentedControl } from './components/ui.tsx';
import { createPresets, type Preset, type PresetId } from './presets.ts';
import { createProblemReporter } from './report/problem-report.ts';
import { useTheme } from './use-theme.ts';

type ResultTab = 'ast' | 'problems' | 'rules';

export function App() {
  const [presets] = useState(createPresets);
  const [initial] = useState(() => readInitialState(presets));
  const [preset, setPreset] = useState<Preset>(initial.preset);
  const [specText, setSpecText] = useState(initial.preset.specText);
  const [tab, setTab] = useState<ResultTab>(initial.tab);
  const { theme, toggleTheme } = useTheme();
  const editorRef = useRef<SpecEditorHandle>(null);

  const deferredText = useDeferredValue(specText);
  const { parseSpec } = preset;
  const { ast, parseMs } = useMemo(() => timeParse(parseSpec, deferredText), [parseSpec, deferredText]);
  const report = useMemo(() => createProblemReporter(parseSpec)(deferredText), [parseSpec, deferredText]);
  const unrecognizedLines = new Set(ast.unrecognized.map(({ line }) => line));
  const isModified = specText !== preset.specText;
  const problems = problemCount(report);
  const hasProblems = problems !== '0';
  const lineCount = specText === '' ? 0 : specText.split('\n').length;

  const choosePreset = (id: PresetId) => {
    const next = presets.find((each) => each.id === id);
    if (!next) return;
    setPreset(next);
    setSpecText(next.specText);
  };

  const revealLine = (line: number) => editorRef.current?.revealLine(line);

  return (
    <div className="flex min-h-full flex-col lg:h-full">
      <header className="sticky top-0 z-30 border-b bg-background/80 backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-foreground text-background">
              <Braces className="size-4" />
            </div>
            <span className="truncate text-sm font-semibold tracking-tight">spec-by-example-parser</span>
            <span className="text-muted-foreground/60">/</span>
            <span className="truncate text-sm text-muted-foreground">playground</span>
            <span className="hidden sm:inline-flex">
              <Badge>experiment</Badge>
            </span>
          </div>
          <IconButton
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="order-2 sm:order-3"
          >
            {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </IconButton>
          <div className="order-3 flex w-full flex-wrap items-center gap-2 sm:order-2 sm:w-auto">
            <PresetPicker presets={presets} value={preset.id} onChange={choosePreset} />
          </div>
        </div>
</header>

      <main className="grid flex-1 gap-3 p-3 lg:min-h-0 lg:grid-cols-2">
        <Panel
          className="h-[52dvh] min-h-80 lg:h-auto"
          title={
            <>
              <FileText className="size-4 shrink-0 text-muted-foreground" />
              <span className="truncate font-mono text-[12.5px]">{preset.fileName}</span>
              {isModified && <span title="Edited" className="size-1.5 shrink-0 rounded-full bg-muted-foreground" />}
            </>
          }
          actions={
            <>
              <span className="hidden font-mono text-[11px] text-muted-foreground tabular-nums sm:inline">
                {lineCount} lines
              </span>
              {unrecognizedLines.size > 0 && <Badge tone="danger">{unrecognizedLines.size} unrecognized</Badge>}
            </>
          }
        >
          <SpecEditor
            ref={editorRef}
            value={specText}
            onChange={setSpecText}
            unrecognizedLines={unrecognizedLines}
          />
        </Panel>

          <Panel
            className="h-[75dvh] min-h-96 lg:h-auto"
            title={
              <SegmentedControl<ResultTab>
                label="Result"
                size="sm"
                value={tab}
                onChange={setTab}
                options={[
                  { value: 'ast', label: 'AST' },
                  {
                    value: 'problems',
                    label: 'Problems',
                    badge: <Badge tone={hasProblems ? 'danger' : 'neutral'}>{problems}</Badge>,
                  },
                  { value: 'rules', label: 'Rules' },
                ]}
              />
            }
            actions={
              <>
                <span className="hidden text-[12px] text-muted-foreground xl:inline">{preset.summary}</span>
                <Badge>markdown-it</Badge>
              </>
            }
          >
            {tab === 'ast' && <AstView ast={ast} />}
            {tab === 'problems' && (
              <ProblemsView unrecognized={ast.unrecognized} report={report} onRevealLine={revealLine} />
            )}
            {tab === 'rules' && <RulesView ruleSources={preset.ruleSources} fileName={preset.fileName} />}
          </Panel>
      </main>

      <footer className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t px-4 py-2 font-mono text-[11px] text-muted-foreground tabular-nums">
        <span className="flex items-center gap-1.5">
          <span className={`size-1.5 rounded-full ${hasProblems ? 'bg-danger' : 'bg-syntax-string'}`} />
          markdown-it parsed in {parseMs.toFixed(2)} ms
        </span>
        <span>{pluralize(ast.concepts.length, 'concept')}</span>
        <span>{pluralize(ast.scenarios.length, 'scenario')}</span>
        <span>{pluralize(ast.unrecognized.length, 'unrecognized line', 'unrecognized lines')}</span>
        <span>{pluralize(Number(problems), 'problem')}</span>
      </footer>
    </div>
  );
}

function PresetPicker({
  presets,
  value,
  onChange,
}: {
  presets: Preset[];
  value: PresetId;
  onChange: (id: PresetId) => void;
}) {
  const choose = (id: string) => {
    const chosen = presets.find((each) => each.id === id);
    if (chosen) onChange(chosen.id);
  };

  return (
    <label className="relative flex min-w-0 flex-1 items-center sm:w-56 sm:flex-none">
      <span className="sr-only">Preset</span>
      <select
        value={value}
        onChange={(event) => choose(event.target.value)}
        className="h-8 w-full min-w-0 appearance-none truncate rounded-lg border bg-card pr-8 pl-3 text-[13px] font-medium transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
      >
        {presets.map((each) => (
          <option key={each.id} value={each.id}>
            {each.label}
          </option>
        ))}
      </select>
      <ChevronsUpDown className="pointer-events-none absolute right-2.5 size-3.5 text-muted-foreground" />
    </label>
  );
}

function timeParse(parseSpec: Preset['parseSpec'], specText: string) {
  const startedAt = performance.now();
  const ast = parseSpec(specText);
  const parseMs = performance.now() - startedAt;

  return { ast, parseMs };
}

function problemCount(report: string): string {
  const [heading = ''] = report.split(' ', 1);

  return heading;
}

function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  const noun = count === 1 ? singular : plural;

  return `${count} ${noun}`;
}

/** Lets a link open a preset or a tab directly, e.g. `?preset=refunds&tab=problems`. */
function readInitialState(presets: Preset[]): { preset: Preset; tab: ResultTab } {
  const params = new URLSearchParams(window.location.search);
  const presetId = params.get('preset');
  const tabParam = params.get('tab');
  const [firstPreset] = presets;
  const found = presets.find((each) => each.id === presetId) ?? firstPreset;
  if (!found) throw new Error('The playground has no presets');
  const tab: ResultTab = tabParam === 'problems' || tabParam === 'rules' ? tabParam : 'ast';

  return { preset: found, tab };
}
