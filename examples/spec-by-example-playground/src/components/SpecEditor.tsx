type SpecEditorProps = {
  value: string;
  onChange: (value: string) => void;
  unrecognizedLines: ReadonlySet<number>;
  placeholder: string;
};

/**
 * The textarea draws no text of its own and sits over the painted lines in
 * one grid cell, so both wrap the same way and grow together without
 * measuring or syncing scroll.
 */
export function SpecEditor({ value, onChange, unrecognizedLines, placeholder }: SpecEditorProps) {
  const sourceLines = value.split('\n');

  return (
    <div className="pane-scroll font-mono text-[14px] leading-6">
      <div className="grid min-h-full">
        <div aria-hidden className="pointer-events-none [grid-area:1/1] py-3">
          {sourceLines.map((text, index) => {
            const line = index + 1;
            const isUnrecognized = unrecognizedLines.has(line);

            return (
              <div key={line} className="relative min-h-6 pr-4 pl-[60px]">
                <span
                  className={`absolute left-0 w-11 text-right select-none ${isUnrecognized ? 'text-error' : 'text-soft'}`}
                >
                  {line}
                </span>
                <PaintedLine text={text} />
              </div>
            );
          })}
        </div>
        <textarea
          aria-label="Spec text"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          placeholder={placeholder}
          className="relative [grid-area:1/1] m-0 box-border h-full w-full resize-none overflow-hidden border-0 bg-transparent py-3 pr-4 pl-[60px] font-[inherit] wrap-anywhere whitespace-pre-wrap text-transparent caret-ink outline-offset-[-2px] placeholder:text-soft"
        />
      </div>
    </div>
  );
}

function PaintedLine({ text }: { text: string }) {
  const tokens = text.split(/(\{[^}]+\}|"[^"]+")/).filter(Boolean);

  return tokens.map((token, index) => (
    <span key={index} className={`wrap-anywhere whitespace-pre-wrap ${tokenColor(token)}`}>
      {token}
    </span>
  ));
}

function tokenColor(token: string): string {
  if (token.startsWith('{')) return 'text-var';
  if (token.startsWith('"')) return 'text-lit';

  return 'text-ink';
}
