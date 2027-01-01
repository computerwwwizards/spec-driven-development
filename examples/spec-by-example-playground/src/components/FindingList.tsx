import { CircleX, Info, TriangleAlert } from 'lucide-react';
import type { Finding, FindingLevel } from '../report/problem-report.ts';

type FindingListProps = {
  findings: readonly Finding[];
  picked?: number;
  onPick: (index: number | undefined) => void;
};

export function FindingList({ findings, picked, onPick }: FindingListProps) {
  const levels: FindingLevel[] = ['error', 'warning', 'suggestion'];
  const tallies = levels.flatMap((level) => {
    const count = findings.filter((finding) => finding.level === level).length;
    const noun = count === 1 ? level : `${level}s`;

    return count === 0 ? [] : [{ level, label: `${count} ${noun}` }];
  });

  return (
    <div className="flex flex-col gap-1">
      <p className="m-0 flex min-h-8 flex-wrap items-center gap-x-4 gap-y-1.5 text-[14.4px]">
        {tallies.map(({ level, label }) => (
          <span key={level} className="flex items-center gap-1.5">
            <LevelIcon level={level} />
            {label}
          </span>
        ))}
      </p>
      {findings.map((finding, index) => {
        const isPicked = picked === index;
        const lineLabel = finding.lines ? String(finding.lines.first) : '';

        return (
          <button
            key={`${finding.rule}-${finding.lines?.first}-${finding.span?.start}-${index}`}
            type="button"
            aria-pressed={isPicked}
            onClick={() => onPick(isPicked ? undefined : index)}
            className={`-mx-2 grid min-h-11 cursor-pointer grid-cols-[16px_32px_minmax(0,1fr)] items-start gap-2.5 rounded-md border px-2 py-2.5 text-left font-[inherit] text-ink ${isPicked ? 'border-line bg-on' : 'border-transparent bg-transparent'}`}
          >
            <span className="pt-[3px]">
              <LevelIcon level={finding.level} />
            </span>
            <span className="text-right text-soft">
              <span className="sr-only">Line </span>
              {lineLabel}
            </span>
            <span className="min-w-0 wrap-anywhere">
              <span className="sr-only">{finding.level}: </span>
              {finding.message}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function LevelIcon({ level }: { level: FindingLevel }) {
  if (level === 'error') return <CircleX aria-hidden className="size-4 shrink-0 text-error" />;
  if (level === 'warning') return <TriangleAlert aria-hidden className="size-4 shrink-0 text-warning" />;

  return <Info aria-hidden className="size-4 shrink-0 text-suggestion" />;
}
