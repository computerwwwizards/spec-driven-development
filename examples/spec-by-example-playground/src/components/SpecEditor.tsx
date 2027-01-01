import { useEffect, useRef } from 'react';
import type { Finding, FindingLevel } from '../report/problem-report.ts';

type Mark = { start: number; end: number; level: FindingLevel };

type SpecEditorProps = {
  value: string;
  onChange: (value: string) => void;
  unrecognizedLines: ReadonlySet<number>;
  /** Findings whose words are underlined, when the report is shown. */
  findings: readonly Finding[];
  highlight?: { first: number; last: number };
};

/**
 * The textarea draws no text of its own and sits over the painted lines in
 * one grid cell, so both wrap the same way and grow together without
 * measuring or syncing scroll.
 */
export function SpecEditor({ value, onChange, unrecognizedLines, findings, highlight }: SpecEditorProps) {
  const linesRef = useRef<HTMLDivElement>(null);
  const sourceLines = value.split('\n');
  const marksByLine = groupMarks(findings);

  useEffect(() => {
    if (!highlight) return;
    const selector = `[data-line="${highlight.first}"]`;
    const firstLine = linesRef.current?.querySelector(selector);
    firstLine?.scrollIntoView({ block: 'nearest' });
  }, [highlight]);

  return (
    <div className="pane-scroll font-mono text-[14px] leading-6">
      <div className="grid min-h-full">
        <div ref={linesRef} aria-hidden className="pointer-events-none [grid-area:1/1] py-3">
          {sourceLines.map((text, index) => {
            const line = index + 1;
            const isPicked = highlight !== undefined && line >= highlight.first && line <= highlight.last;
            const isUnrecognized = unrecognizedLines.has(line);
            const marks = marksByLine.get(line) ?? [];

            return (
              <div
                key={line}
                data-line={line}
                className={`relative min-h-6 pr-4 pl-[60px] ${isPicked ? 'bg-on' : ''}`}
              >
                <span
                  className={`absolute left-0 w-11 text-right select-none ${isUnrecognized ? 'text-error' : 'text-soft'}`}
                >
                  {line}
                </span>
                <PaintedLine text={text} marks={marks} />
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
          placeholder="# Write the title of your spec"
          className="relative [grid-area:1/1] m-0 box-border h-full w-full resize-none overflow-hidden border-0 bg-transparent py-3 pr-4 pl-[60px] font-[inherit] wrap-anywhere whitespace-pre-wrap text-transparent caret-ink outline-offset-[-2px] placeholder:text-soft"
        />
      </div>
    </div>
  );
}

function PaintedLine({ text, marks }: { text: string; marks: readonly Mark[] }) {
  const pieces: { text: string; level?: FindingLevel }[] = [];
  let at = 0;

  for (const { start, end, level } of marks) {
    if (start < at) continue;
    pieces.push({ text: text.slice(at, start) }, { text: text.slice(start, end), level });
    at = end;
  }
  pieces.push({ text: text.slice(at) });

  return pieces.flatMap(({ text: pieceText, level }, pieceIndex) => {
    const tokens = pieceText.split(/(\{[^}]+\}|"[^"]+")/).filter(Boolean);
    const underline = level ? `underline decoration-wavy underline-offset-4 ${underlineColor(level)}` : '';

    return tokens.map((token, tokenIndex) => (
      <span
        key={`${pieceIndex}-${tokenIndex}`}
        className={`wrap-anywhere whitespace-pre-wrap ${tokenColor(token)} ${underline}`}
      >
        {token}
      </span>
    ));
  });
}

function underlineColor(level: FindingLevel): string {
  const colors: Record<FindingLevel, string> = {
    error: 'decoration-error',
    warning: 'decoration-warning',
    suggestion: 'decoration-suggestion',
  };

  return colors[level];
}

function tokenColor(token: string): string {
  if (token.startsWith('{')) return 'text-var';
  if (token.startsWith('"')) return 'text-lit';

  return 'text-ink';
}

function groupMarks(findings: readonly Finding[]): Map<number, Mark[]> {
  const marksByLine = new Map<number, Mark[]>();

  for (const { lines, span, level } of findings) {
    if (!lines || !span) continue;
    const marks = marksByLine.get(lines.first) ?? [];
    marks.push({ ...span, level });
    marksByLine.set(lines.first, marks);
  }

  return marksByLine;
}
