import type { ReaderId } from '../reader-choice.ts';
import type { RunTiming } from '../use-stream-run.ts';

type StreamTimelineProps = {
  timings: Partial<Record<ReaderId, RunTiming>>;
  activeReader: ReaderId;
  readerLabels: Record<ReaderId, string>;
  elapsedMs: number;
};

const enum Scale {
  /** Keeps the axis readable before the first chunk has told us how long a run takes. */
  MinimumMs = 1000,
  /** Below this, a difference is timer noise rather than something the reader did. */
  NoticeableMs = 50,
}

/**
 * One row per reader: when each chunk landed, when the first scenario was
 * ready, and when the whole file would have been ready if the page had
 * waited for the last byte and parsed once.
 */
export function StreamTimeline({ timings, activeReader, readerLabels, elapsedMs }: StreamTimelineProps) {
  const readers: ReaderId[] = ['pandoc', 'markdown-it'];
  const ends = readers.flatMap((reader) => {
    const timing = timings[reader];

    return timing ? [endOf(timing, elapsedMs)] : [];
  });
  const scaleMs = Math.max(Scale.MinimumMs, ...ends);

  return (
    <section aria-label="Streaming compared with waiting for the whole file" className="border-b px-3 py-3">
      <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-[12.5px] font-medium">Streaming vs. waiting for the whole file</h2>
        <Legend />
      </div>
      <div className="space-y-3">
        {readers.map((reader) => (
          <TimelineRow
            key={reader}
            label={readerLabels[reader]}
            isActive={reader === activeReader}
            timing={timings[reader]}
            scaleMs={scaleMs}
            elapsedMs={elapsedMs}
          />
        ))}
      </div>
      <div className="mt-1.5 flex justify-between pl-0 font-mono text-[10.5px] text-muted-foreground tabular-nums sm:pl-24">
        <span>0 s</span>
        <span>{formatSeconds(scaleMs)}</span>
      </div>
    </section>
  );
}

function endOf(timing: RunTiming, elapsedMs: number): number {
  const waited = waitedMs(timing) ?? 0;
  const streamed = timing.isFinished ? (timing.lastChunkMs ?? 0) : elapsedMs;

  return Math.max(waited, streamed);
}

function waitedMs({ allBytesMs, parseOnceMs }: RunTiming): number | undefined {
  if (allBytesMs === undefined || parseOnceMs === undefined) return undefined;

  return allBytesMs + parseOnceMs;
}

type TimelineRowProps = {
  label: string;
  isActive: boolean;
  timing: RunTiming | undefined;
  scaleMs: number;
  elapsedMs: number;
};

function TimelineRow({ label, isActive, timing, scaleMs, elapsedMs }: TimelineRowProps) {
  const percentOf = (ms: number) => `${Math.min(100, (ms / scaleMs) * 100)}%`;
  const waited = timing ? waitedMs(timing) : undefined;
  const isRunning = timing !== undefined && !timing.isFinished;
  const streamedUntil = isRunning ? elapsedMs : (timing?.lastChunkMs ?? 0);

  return (
    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[5.5rem_1fr] sm:items-center sm:gap-2">
      <div className="flex items-center gap-1.5 text-[12px]">
        <span className={`size-1.5 rounded-full ${isActive ? 'bg-info' : 'bg-muted-foreground/50'}`} />
        <span className={isActive ? 'font-medium' : 'text-muted-foreground'}>{label}</span>
      </div>
      <div>
        <div className="relative h-6 overflow-hidden rounded-md border bg-muted/60">
          {timing && (
            <>
              <div
                className="absolute inset-y-0 left-0 bg-info-soft transition-[width] duration-100"
                style={{ width: percentOf(streamedUntil) }}
              />
              {timing.allBytesMs !== undefined && (
                <div
                  title="Every byte has arrived"
                  className="absolute inset-y-0 border-l border-dashed border-muted-foreground"
                  style={{ left: percentOf(timing.allBytesMs) }}
                />
              )}
              {timing.allBytesMs !== undefined && waited !== undefined && (
                <div
                  title="Waiting for the file, then parsing it once"
                  className="absolute inset-y-1 rounded-sm bg-muted-foreground/35"
                  style={{ left: percentOf(timing.allBytesMs), width: percentOf(waited - timing.allBytesMs) }}
                />
              )}
              {timing.chunkMs.map((ms, index) => (
                <div
                  key={index}
                  className="absolute inset-y-1 w-px bg-info"
                  style={{ left: percentOf(ms) }}
                />
              ))}
              {timing.firstScenarioMs !== undefined && (
                <div
                  title="First scenario ready"
                  className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-info ring-2 ring-card"
                  style={{ left: percentOf(timing.firstScenarioMs) }}
                />
              )}
            </>
          )}
        </div>
        <RowSummary timing={timing} waited={waited} label={label} />
      </div>
    </div>
  );
}

function RowSummary({ timing, waited, label }: { timing: RunTiming | undefined; waited: number | undefined; label: string }) {
  if (!timing) {
    return <p className="mt-1 text-[11.5px] text-muted-foreground">Not run yet: choose {label} and press Play.</p>;
  }
  const firstScenario = timing.firstScenarioMs;
  const lastChunk = timing.lastChunkMs;

  return (
    <>
      <dl className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">
        <Figure name="first scenario" ms={firstScenario} strong />
        <Figure name="last chunk" ms={lastChunk} />
        <Figure name="whole file, parsed once" ms={waited} />
      </dl>
      {timing.isFinished && firstScenario !== undefined && waited !== undefined && (
        <Verdict firstScenarioMs={firstScenario} waitedMs={waited} lastChunkMs={lastChunk} />
      )}
    </>
  );
}

function Figure({ name, ms, strong = false }: { name: string; ms: number | undefined; strong?: boolean }) {
  return (
    <div className="flex gap-1">
      <dt>{name}</dt>
      <dd className={strong ? 'font-medium text-foreground' : 'text-foreground/80'}>
        {ms === undefined ? '…' : formatSeconds(ms)}
      </dd>
    </div>
  );
}

function Verdict({
  firstScenarioMs,
  waitedMs: waited,
  lastChunkMs,
}: {
  firstScenarioMs: number;
  waitedMs: number;
  lastChunkMs: number | undefined;
}) {
  const earlier = waited - firstScenarioMs;
  const lateBy = lastChunkMs === undefined ? 0 : lastChunkMs - waited;
  const earlierText = `${formatSeconds(earlier)} sooner`;
  const lateText =
    lateBy > Scale.NoticeableMs ? `, but the stream ends ${formatSeconds(lateBy)} after it (one parse per line)` : '';

  if (earlier < Scale.NoticeableMs) {
    return (
      <p className="mt-0.5 text-[11.5px] text-muted-foreground">
        The first scenario comes with the last byte, so streaming gains nothing on this spec{lateText}.
      </p>
    );
  }

  return (
    <p className="mt-0.5 text-[11.5px] text-muted-foreground">
      The first scenario is ready <span className="font-medium text-foreground">{earlierText}</span> than the whole
      file{lateText}.
    </p>
  );
}

function Legend() {
  return (
    <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
      <li className="flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-info" /> first scenario
      </li>
      <li className="flex items-center gap-1.5">
        <span className="h-3 w-px bg-info" /> chunk
      </li>
      <li className="flex items-center gap-1.5">
        <span className="h-3 border-l border-dashed border-muted-foreground" /> last byte
      </li>
      <li className="flex items-center gap-1.5">
        <span className="h-2 w-3 rounded-sm bg-muted-foreground/35" /> parse once
      </li>
    </ul>
  );
}

function formatSeconds(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;

  return `${(ms / 1000).toFixed(2)} s`;
}
