import { useImperativeHandle, useRef, type Ref } from 'react';

export type SpecEditorHandle = {
  revealLine: (line: number) => void;
};

type SpecEditorProps = {
  value: string;
  onChange: (value: string) => void;
  unrecognizedLines: ReadonlySet<number>;
  /** While a stream runs, the characters already sent: their lines are tinted. */
  sentCharacters?: number;
  readOnly?: boolean;
  ref?: Ref<SpecEditorHandle>;
};

const enum Metrics {
  LineHeight = 24,
  PaddingY = 12,
}

/**
 * A textarea sized to its content inside one scroll container, so the gutter
 * and the line highlights scroll with the text without syncing scroll events.
 */
export function SpecEditor({
  value,
  onChange,
  unrecognizedLines,
  sentCharacters,
  readOnly = false,
  ref,
}: SpecEditorProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const sourceLines = value.split('\n');
  const lineNumbers = sourceLines.map((_, index) => index + 1);
  const lineLengths = sourceLines.map((line) => line.length);
  const longestLine = Math.max(0, ...lineLengths);
  const placeholder = '# Title\n\nWhat the rule says, in one paragraph.\n\n## Scenarios\n\n### A scenario\n\n1. a step';
  const placeholderLineCount = placeholder.split('\n').length;
  const heightInLines = value === '' ? placeholderLineCount : lineNumbers.length;
  const textHeight = heightInLines * Metrics.LineHeight + Metrics.PaddingY * 2;
  const isStreaming = sentCharacters !== undefined;
  const sentText = value.slice(0, sentCharacters ?? 0);
  const sentLineCount = isStreaming ? sentText.split('\n').length : 0;

  useImperativeHandle(ref, () => ({
    revealLine(line) {
      const scroller = scrollerRef.current;
      const textarea = textareaRef.current;
      if (!scroller || !textarea) return;
      const lineTop = (line - 1) * Metrics.LineHeight;
      const centeredTop = lineTop - scroller.clientHeight / 3;
      const linesBefore = sourceLines.slice(0, line - 1);
      const lineStart = linesBefore.reduce((offset, text) => offset + text.length + 1, 0);
      const lineEnd = lineStart + (sourceLines[line - 1]?.length ?? 0);

      scroller.scrollTo({ top: centeredTop, behavior: 'smooth' });
      textarea.focus({ preventScroll: true });
      textarea.setSelectionRange(lineStart, lineEnd);
    },
  }));

  const lineTint = (line: number) => {
    if (unrecognizedLines.has(line)) return 'bg-danger-soft shadow-[inset_2px_0_0_var(--danger)]';
    if (isStreaming && line === sentLineCount) return 'bg-info-soft shadow-[inset_2px_0_0_var(--info)]';
    if (isStreaming && line < sentLineCount) return 'bg-info-soft/60';

    return '';
  };

  return (
    <div ref={scrollerRef} className="absolute inset-0 overflow-auto font-mono text-[13px]">
      <div className="flex min-h-full min-w-max">
        <div
          aria-hidden
          className="sticky left-0 z-10 shrink-0 border-r bg-card pr-3 pl-4 text-right text-muted-foreground/70 select-none"
          style={{ paddingBlock: Metrics.PaddingY }}
        >
          {lineNumbers.map((line) => {
            const isUnrecognized = unrecognizedLines.has(line);
            const numberStyle = isUnrecognized ? 'text-danger font-medium' : '';

            return (
              <div
                key={line}
                className={`relative tabular-nums ${numberStyle}`}
                style={{ height: Metrics.LineHeight, lineHeight: `${Metrics.LineHeight}px` }}
              >
                {isUnrecognized && (
                  <span className="absolute top-1/2 -left-2.5 size-1.5 -translate-y-1/2 rounded-full bg-danger" />
                )}
                {line}
              </div>
            );
          })}
        </div>
        <div className="relative flex-1">
          <div aria-hidden className="pointer-events-none absolute inset-0" style={{ paddingBlock: Metrics.PaddingY }}>
            {lineNumbers.map((line) => (
              <div key={line} className={lineTint(line)} style={{ height: Metrics.LineHeight }} />
            ))}
          </div>
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            readOnly={readOnly}
            wrap="off"
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            aria-label="Spec source"
            placeholder={placeholder}
            className="relative block min-w-full resize-none overflow-hidden bg-transparent px-4 whitespace-pre text-foreground caret-foreground outline-none placeholder:text-muted-foreground/50"
            style={{
              height: textHeight,
              width: `calc(${longestLine}ch + 2.5rem)`,
              paddingBlock: Metrics.PaddingY,
              lineHeight: `${Metrics.LineHeight}px`,
            }}
          />
        </div>
      </div>
    </div>
  );
}
