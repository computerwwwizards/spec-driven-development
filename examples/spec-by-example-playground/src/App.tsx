import type { SpecAst, SpecReader } from '@computerwwwizards/spec-by-example-parser';
import { Contrast } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useReducer, useState } from 'react';
import { AstTree, type FlippedBranches } from './components/AstTree.tsx';
import { SpecEditor } from './components/SpecEditor.tsx';
import { createFormats, createParser, transcode } from './formats.ts';
import { createPresets } from './presets.ts';
import { createSpecReducer, createSpecState, parseAstOnScreen, pointAtTextOnScreen } from './spec-state.ts';
import { useCopied } from './use-copied.ts';
import { useTheme } from './use-theme.ts';

export function App() {
  const [presets] = useState(createPresets);
  const [formats] = useState(createFormats);
  const [reduceSpec] = useState(() => createSpecReducer({ transcode, createParser }));
  const [spec, dispatch] = useReducer(reduceSpec, undefined, () => {
    const preset = readInitialChoice(presets, 'preset');
    const format = readInitialChoice(formats, 'format');

    return createSpecState(preset, format);
  });
  const { preset, format, specText, readers, switchingTo } = spec;
  const [flipped, setFlipped] = useState<FlippedBranches>({});
  const { theme, toggleTheme } = useTheme();
  const { copied, copy } = useCopied();

  // Reading the AST a keystroke behind keeps typing quick; Asciidoctor takes tens of milliseconds per read.
  const deferredSpec = useDeferredValue(spec);
  const { astSource, readers: sourceReaders } = deferredSpec;
  const parsedAst = useMemo(() => parseAstOnScreen({ astSource, readers: sourceReaders }), [astSource, sourceReaders]);
  const ast = parsedAst && pointAtTextOnScreen(parsedAst, specText);
  const hasReader = format.id in readers;
  const unrecognized = ast?.unrecognized ?? [];
  const unrecognizedLines = new Set(unrecognized.map(({ line }) => line));
  const isBlank = specText.trim() === '';
  const shownFormat = switchingTo ?? format;

  useEffect(() => {
    if (hasReader) return;
    let isCurrent = true;
    const keepReader = (loaded: SpecReader) => {
      if (isCurrent) dispatch({ type: 'readerLoaded', formatId: format.id, read: loaded });
    };
    format.loadReader().then(keepReader);

    return () => {
      isCurrent = false;
    };
  }, [format, hasReader]);

  const typeSpec = (typed: string) => dispatch({ type: 'typed', specText: typed });

  const choosePreset = (id: string) => {
    const next = presets.find((each) => each.id === id);
    if (!next) return;
    dispatch({ type: 'presetChosen', preset: next });
    setFlipped({});
  };

  /** Only the text's format changes, so what was written stays. */
  const chooseFormat = (id: string) => {
    const next = formats.find((each) => each.id === id);
    if (!next) return;
    dispatch({ type: 'formatChosen', format: next });
  };

  const copyAst = () => {
    if (!ast) return;
    const json = JSON.stringify(ast, null, 2);
    copy(json);
  };

  return (
    <div className="box-border flex min-h-dvh bg-page text-ink min-[980px]:h-dvh min-[980px]:overflow-auto">
      <main className="grid min-w-0 flex-1 grid-cols-[repeat(auto-fit,minmax(min(380px,100%),1fr))]">
        <section aria-label="Spec" className="flex min-w-0 flex-col border-r [--pane-height:420px] min-[980px]:[--pane-height:480px]">
          <div className="pane-head px-4">
            <h1 className="m-0 text-[14.4px] font-semibold">Spec</h1>
            <div className="flex min-w-0 gap-2">
              <select aria-label="Format" value={shownFormat.id} onChange={(event) => chooseFormat(event.target.value)} className="control w-auto shrink-0">
                {formats.map((each) => (
                  <option key={each.id} value={each.id}>
                    {each.label}
                  </option>
                ))}
              </select>
              <select aria-label="Example" value={preset.id} onChange={(event) => choosePreset(event.target.value)} className="control max-w-[250px]">
                {presets.map((each) => (
                  <option key={each.id} value={each.id}>
                    {each.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="pane-body">
            <SpecEditor value={specText} onChange={typeSpec} unrecognizedLines={unrecognizedLines} placeholder={format.placeholder} />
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
              <AstPane ast={ast} isBlank={isBlank} formatLabel={format.label} flipped={flipped} onFlippedChange={setFlipped} />
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

type AstPaneProps = {
  ast: SpecAst | undefined;
  isBlank: boolean;
  formatLabel: string;
  flipped: FlippedBranches;
  onFlippedChange: (flipped: FlippedBranches) => void;
};

function AstPane({ ast, isBlank, formatLabel, flipped, onFlippedChange }: AstPaneProps) {
  if (!ast) return <p className="mt-[120px] text-center text-soft">Loading the {formatLabel} reader…</p>;
  if (isBlank) return <p className="mt-[120px] text-center text-soft">The AST appears here as you write.</p>;

  return <AstTree ast={ast} flipped={flipped} onFlippedChange={onFlippedChange} />;
}

type Choice = { id: string };

/** Lets a link open an example in a format directly, e.g. `?format=yaml&preset=complex`. */
function readInitialChoice<T extends Choice>(choices: T[], param: string): T {
  const params = new URLSearchParams(window.location.search);
  const chosenId = params.get(param);
  const [firstChoice] = choices;
  const found = choices.find((each) => each.id === chosenId) ?? firstChoice;
  if (!found) throw new Error(`The playground has no ${param} to choose`);

  return found;
}
