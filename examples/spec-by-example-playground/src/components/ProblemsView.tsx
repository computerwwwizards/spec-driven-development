import type { SpecAst } from '@computerwwwizards/spec-by-example-parser';
import { CircleCheck, CornerDownRight } from 'lucide-react';

type ProblemsViewProps = {
  unrecognized: SpecAst['unrecognized'];
  report: string;
  onRevealLine: (line: number) => void;
};

export function ProblemsView({ unrecognized, report, onRevealLine }: ProblemsViewProps) {
  const isClean = unrecognized.length === 0;
  const lineNoun = unrecognized.length === 1 ? 'line' : 'lines';

  return (
    <div className="absolute inset-0 overflow-auto">
      <section className="border-b px-4 py-4">
        <h3 className="mb-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Unrecognized {lineNoun}
        </h3>
        {isClean ? (
          <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
            <CircleCheck className="size-4 text-syntax-string" />
            Every line with text was read by a rule.
          </p>
        ) : (
          <ul className="overflow-hidden rounded-lg border">
            {unrecognized.map(({ line, text }) => (
              <li key={line} className="border-b last:border-b-0">
                <button
                  type="button"
                  onClick={() => onRevealLine(line)}
                  className="group flex w-full items-center gap-3 px-3 py-1.5 text-left font-mono text-[12.5px] transition-colors hover:bg-accent"
                >
                  <span className="w-7 shrink-0 text-right text-danger tabular-nums">{line}</span>
                  <span className="min-w-0 flex-1 truncate whitespace-pre">{text}</span>
                  <CornerDownRight className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="px-4 py-4">
        <h3 className="mb-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">
          <code className="normal-case tracking-normal">reportProblems(specText)</code>
        </h3>
        <pre className="overflow-x-auto rounded-lg border bg-muted/50 p-3 font-mono text-[12.5px] leading-6">
          {report}
        </pre>
      </section>
    </div>
  );
}
