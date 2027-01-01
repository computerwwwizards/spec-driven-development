import { Braces, ChevronsUpDown, FileText, LoaderCircle, Moon, Sun, TriangleAlert } from 'lucide-react';
import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { AstView } from './components/AstView.tsx';
import { ProblemsView } from './components/ProblemsView.tsx';
import { RulesView } from './components/RulesView.tsx';
import { SpecEditor, type SpecEditorHandle } from './components/SpecEditor.tsx';
import { StreamView } from './components/StreamView.tsx';
import { Badge, IconButton, Panel, SegmentedControl } from './components/ui.tsx';
import type { PandocStatus } from './pandoc/pandoc-worker-reader.ts';
import { createPresets, type Preset, type PresetId } from './presets.ts';
import { describeProblems } from './problem-reporter.ts';
import { createPandocParse, type ReaderId } from './reader-choice.ts';
import { useAsyncParse } from './use-async-parse.ts';
import { usePandocReader } from './use-pandoc-reader.ts';
import { useStreamRun } from './use-stream-run.ts';
import { useTheme } from './use-theme.ts';

type View = 'parse' | 'stream';
type ResultTab = 'ast' | 'problems' | 'rules';

export function App() {
  const [presets] = useState(createPresets);
  const [initial] = useState(() => readInitialState(presets));
  const [preset, setPreset] = useState<Preset>(initial.preset);
  const [specText, setSpecText] = useState(initial.preset.specText);
  const [view, setView] = useState<View>(initial.view);
  const [tab, setTab] = useState<ResultTab>(initial.tab);
  const [chosenReader, setChosenReader] = useState<ReaderId>(initial.reader);
  const { theme, toggleTheme } = useTheme();
  const streamRun = useStreamRun();
  const editorRef = useRef<SpecEditorHandle>(null);
  const { reader: pandocReader, status: pandocStatus } = usePandocReader(chosenReader === 'pandoc');

  const deferredText = useDeferredValue(specText);
  const { parseSpec, rules } = preset;
  const isPandocReady = pandocStatus.kind === 'ready';
  const pandocParse = useMemo(
    () => (isPandocReady ? createPandocParse(pandocReader, rules) : undefined),
    [isPandocReady, pandocReader, rules],
  );
  const wantedPandocParse = chosenReader === 'pandoc' ? pandocParse : undefined;
  const markdownItParsed = useMemo(() => timeParse(parseSpec, deferredText), [parseSpec, deferredText]);
  const pandocParsed = useAsyncParse(wantedPandocParse, deferredText);
  const shownReader: ReaderId = pandocParsed ? 'pandoc' : 'markdown-it';
  const { ast, parseMs } = pandocParsed ?? markdownItParsed;
  const streamReader: ReaderId = wantedPandocParse ? 'pandoc' : 'markdown-it';
  const streamParse = wantedPandocParse ?? parseSpec;
  const pandocVersion = pandocStatus.kind === 'ready' ? pandocStatus.pandocVersion : '3.14';
  const readerLabels: Record<ReaderId, string> = { pandoc: `Pandoc ${pandocVersion}`, 'markdown-it': 'markdown-it' };
  const report = useMemo(() => describeProblems(ast), [ast]);
  const unrecognizedLines = new Set(ast.unrecognized.map(({ line }) => line));
  const isModified = specText !== preset.specText;
  const isStreaming = view === 'stream' && streamRun.status === 'running';
  const problems = problemCount(report);
  const hasProblems = problems !== '0';
  const lineCount = specText === '' ? 0 : specText.split('\n').length;

  const choosePreset = (id: PresetId) => {
    const next = presets.find((each) => each.id === id);
    if (!next) return;
    streamRun.forget();
    setPreset(next);
    setSpecText(next.specText);
  };

  const editText = (text: string) => {
    streamRun.forget();
    setSpecText(text);
  };

  const changeView = (next: View) => {
    streamRun.stop();
    setView(next);
  };

  const chooseReader = (next: ReaderId) => {
    streamRun.stop();
    setChosenReader(next);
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
            <SegmentedControl<ReaderId>
              label="Reader"
              value={chosenReader}
              onChange={chooseReader}
              options={[
                { value: 'pandoc', label: 'Pandoc', badge: <PandocBadge status={pandocStatus} /> },
                { value: 'markdown-it', label: 'markdown-it' },
              ]}
            />
            <SegmentedControl<View>
              label="View"
              value={view}
              onChange={changeView}
              options={[
                { value: 'parse', label: 'Parse' },
                { value: 'stream', label: 'Stream' },
              ]}
            />
          </div>
        </div>
        {chosenReader === 'pandoc' && <PandocStatusBar status={pandocStatus} />}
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
            onChange={editText}
            unrecognizedLines={unrecognizedLines}
            sentCharacters={isStreaming ? streamRun.sentCharacters : undefined}
            readOnly={isStreaming}
          />
        </Panel>

        {view === 'parse' ? (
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
                <Badge tone={shownReader === 'pandoc' ? 'info' : 'neutral'}>{readerLabels[shownReader]}</Badge>
              </>
            }
          >
            {tab === 'ast' && <AstView ast={ast} />}
            {tab === 'problems' && (
              <ProblemsView unrecognized={ast.unrecognized} report={report} onRevealLine={revealLine} />
            )}
            {tab === 'rules' && <RulesView ruleSources={preset.ruleSources} fileName={preset.fileName} />}
          </Panel>
        ) : (
          <Panel
            className="h-[100dvh] min-h-96 sm:h-[75dvh] lg:h-auto"
            title={<span className="font-mono text-[12.5px]">parseStream(specStream)</span>}
            actions={
              <>
                <span className="hidden text-[12px] text-muted-foreground xl:inline">{preset.summary}</span>
                <Badge tone={streamReader === 'pandoc' ? 'info' : 'neutral'}>{readerLabels[streamReader]}</Badge>
              </>
            }
          >
            <StreamView
              run={streamRun}
              specText={specText}
              parse={streamParse}
              reader={streamReader}
              readerLabels={readerLabels}
            />
          </Panel>
        )}
      </main>

      <footer className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t px-4 py-2 font-mono text-[11px] text-muted-foreground tabular-nums">
        <span className="flex items-center gap-1.5">
          <span className={`size-1.5 rounded-full ${hasProblems ? 'bg-danger' : 'bg-syntax-string'}`} />
          {readerLabels[shownReader]} parsed in {parseMs.toFixed(2)} ms
        </span>
        <span>{pluralize(ast.concepts.length, 'concept')}</span>
        <span>{pluralize(ast.scenarios.length, 'scenario')}</span>
        <span>{pluralize(ast.unrecognized.length, 'unrecognized line', 'unrecognized lines')}</span>
        <span>{pluralize(Number(problems), 'problem')}</span>
        <PandocCredit />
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

/** Lets a link open a preset, a view, a tab or a reader directly, e.g. `?preset=refunds&view=stream&reader=markdown-it`. */
function readInitialState(presets: Preset[]): { preset: Preset; view: View; tab: ResultTab; reader: ReaderId } {
  const params = new URLSearchParams(window.location.search);
  const presetId = params.get('preset');
  const viewParam = params.get('view');
  const tabParam = params.get('tab');
  const readerParam = params.get('reader');
  const [firstPreset] = presets;
  const found = presets.find((each) => each.id === presetId) ?? firstPreset;
  if (!found) throw new Error('The playground has no presets');
  const view: View = viewParam === 'stream' ? 'stream' : 'parse';
  const tab: ResultTab = tabParam === 'problems' || tabParam === 'rules' ? tabParam : 'ast';
  const reader: ReaderId = readerParam === 'markdown-it' ? 'markdown-it' : 'pandoc';

  return { preset: found, view, tab, reader };
}

function PandocBadge({ status }: { status: PandocStatus }) {
  if (status.kind === 'failed') return <TriangleAlert aria-label="Pandoc failed to load" className="size-3.5 text-danger" />;
  if (status.kind === 'ready') return null;
  const percent = status.kind === 'downloading' ? Math.floor((status.receivedBytes / status.totalBytes) * 100) : undefined;

  return (
    <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-muted-foreground tabular-nums">
      <LoaderCircle aria-hidden className="size-3 animate-spin" />
      {percent !== undefined && `${percent}%`}
    </span>
  );
}

/** Says what the page is waiting for, so the markdown-it reader shown meanwhile is not mistaken for Pandoc. */
function PandocStatusBar({ status }: { status: PandocStatus }) {
  if (status.kind === 'ready') return null;

  if (status.kind === 'failed') {
    return (
      <div role="status" className="flex items-start gap-2 border-t bg-danger-soft px-4 py-1.5 text-[12px] text-danger">
        <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
        <span className="min-w-0 break-words">
          Pandoc could not load, so the markdown-it reader is used. <span className="font-mono text-[11px]">{status.reason}</span>
        </span>
      </div>
    );
  }

  const received = status.kind === 'downloading' ? status.receivedBytes : 0;
  const total = status.kind === 'downloading' ? status.totalBytes : 1;
  const ratio = status.kind === 'downloading' ? received / total : 1;
  const width = `${Math.round(ratio * 100)}%`;
  const host = status.kind === 'idle' ? '' : new URL(status.mirror).host;
  const megabytes = (bytes: number) => (bytes / 1_000_000).toFixed(1);
  const step: Record<Exclude<PandocStatus['kind'], 'ready' | 'failed'>, string> = {
    idle: 'Loading Pandoc…',
    downloading: `Downloading Pandoc (WebAssembly) from ${host}: ${megabytes(received)} of ${megabytes(total)} MB`,
    verifying: `Checking the download's SHA-384 against the pinned pandoc-wasm 1.2.0 file`,
    starting: 'Starting Pandoc in a worker',
  };

  return (
    <div role="status" className="border-t px-4 py-1.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[12px] text-muted-foreground">
        <span className="flex min-w-0 items-center gap-1.5">
          <LoaderCircle aria-hidden className="size-3.5 shrink-0 animate-spin" />
          <span className="min-w-0 truncate">{step[status.kind]}</span>
        </span>
        <span>The markdown-it reader is shown until Pandoc is ready.</span>
      </div>
      <div className="mt-1.5 h-0.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-info transition-[width] duration-200" style={{ width }} />
      </div>
    </div>
  );
}

function PandocCredit() {
  return (
    <span className="font-sans sm:ml-auto">
      Pandoc reader:{' '}
      <a className="underline underline-offset-2 hover:text-foreground" href="https://pandoc.org" target="_blank" rel="noreferrer">
        Pandoc
      </a>{' '}
      by John MacFarlane,{' '}
      <a
        className="underline underline-offset-2 hover:text-foreground"
        href="https://www.gnu.org/licenses/old-licenses/gpl-2.0.html"
        target="_blank"
        rel="noreferrer"
      >
        GPL-2.0-or-later
      </a>
      , run as WebAssembly from{' '}
      <a
        className="underline underline-offset-2 hover:text-foreground"
        href="https://github.com/pandoc/pandoc-wasm"
        target="_blank"
        rel="noreferrer"
      >
        pandoc-wasm 1.2.0
      </a>
    </span>
  );
}
