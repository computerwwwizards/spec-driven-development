import type {
  Concept,
  ParseSpec,
  Scenario,
  Segment,
  SpecAst,
  Step,
} from '@computerwwwizards/spec-by-example-parser';
import { Play, RotateCcw, Square, TriangleAlert, Waves } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toStream, type StreamOptions } from '../spec-stream.ts';
import type { ArrivedChunk, StreamRun } from '../use-stream-run.ts';
import { Badge, Button, SegmentedControl } from './ui.tsx';

type Speed = 'slow' | 'normal' | 'fast';
type Split = 'part' | 'step';

type StreamViewProps = {
  run: StreamRun;
  specText: string;
  parseSpec: ParseSpec;
};

export function StreamView({ run, specText, parseSpec }: StreamViewProps) {
  const [speed, setSpeed] = useState<Speed>('normal');
  const [split, setSplit] = useState<Split>('part');
  const listRef = useRef<HTMLDivElement>(null);
  const { status, chunks, sentCharacters } = run;
  const isRunning = status === 'running';
  const total = specText.length;
  const progress = total === 0 ? 0 : sentCharacters / total;
  const progressPercent = `${Math.round(progress * 100)}%`;

  useEffect(() => {
    const list = listRef.current;
    list?.scrollTo({ top: list.scrollHeight, behavior: 'smooth' });
  }, [chunks.length]);

  const play = () => {
    const options = streamOptions(split);
    const parseStream = toStream(parseSpec, options);
    const pace = paceOf(speed);
    run.start({ specText, parseStream, ...pace });
  };

  return (
    <div className="absolute inset-0 flex flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
        {isRunning ? (
          <Button onClick={run.reset}>
            <Square className="size-3.5" /> Stop
          </Button>
        ) : (
          <Button variant="primary" onClick={play}>
            {status === 'done' ? <RotateCcw className="size-3.5" /> : <Play className="size-3.5" />}
            {status === 'done' ? 'Replay' : 'Play'}
          </Button>
        )}
        <SegmentedControl<Speed>
          label="Speed"
          size="sm"
          value={speed}
          onChange={setSpeed}
          options={[
            { value: 'slow', label: 'Slow' },
            { value: 'normal', label: 'Normal' },
            { value: 'fast', label: 'Fast' },
          ]}
        />
        <SegmentedControl<Split>
          label="Split chunks"
          size="sm"
          value={split}
          onChange={setSplit}
          options={[
            { value: 'part', label: 'Per part' },
            { value: 'step', label: 'Per step' },
          ]}
        />
      </div>

      <div className="border-b px-3 py-2.5">
        <div className="mb-1.5 flex items-center justify-between font-mono text-[11px] text-muted-foreground tabular-nums">
          <span>
            {sentCharacters} / {total} chars
          </span>
          <span>
            {chunks.length} {chunks.length === 1 ? 'chunk' : 'chunks'}
          </span>
        </div>
        <div className="h-1 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-foreground transition-[width] duration-150" style={{ width: progressPercent }} />
        </div>
        <CallPreview split={split} />
      </div>

      <div ref={listRef} className="min-h-0 flex-1 overflow-auto px-3 py-3">
        {status === 'idle' ? (
          <EmptyStream />
        ) : (
          <ol className="space-y-3">
            {chunks.map((chunk, index) => (
              <ChunkCard key={index} index={index} chunk={chunk} previous={chunks[index - 1]} />
            ))}
            {isRunning && (
              <li className="flex items-center gap-2 px-1 text-[12px] text-muted-foreground">
                <span className="size-1.5 animate-pulse rounded-full bg-info" /> reading…
              </li>
            )}
          </ol>
        )}
      </div>
    </div>
  );
}

function streamOptions(split: Split): StreamOptions {
  if (split === 'part') return {};
  const countSteps = ({ scenarios }: SpecAst) => scenarios.flatMap(({ body }) => body.steps).length;

  return { splitWhen: (before, now) => countSteps(now) > countSteps(before) };
}

function paceOf(speed: Speed): { charactersPerTick: number; tickMs: number } {
  if (speed === 'slow') return { charactersPerTick: 4, tickMs: 90 };
  if (speed === 'fast') return { charactersPerTick: 24, tickMs: 25 };

  return { charactersPerTick: 8, tickMs: 45 };
}

function CallPreview({ split }: { split: Split }) {
  const call =
    split === 'part'
      ? 'toStream(parseSpec)'
      : 'toStream(parseSpec, { splitWhen: (before, now) => countSteps(now) > countSteps(before) })';

  return (
    <p className="mt-2 truncate font-mono text-[11.5px] text-muted-foreground" title={call}>
      {call}
    </p>
  );
}

function EmptyStream() {
  return (
    <div className="flex h-full min-h-48 flex-col items-center justify-center gap-3 text-center">
      <div className="flex size-10 items-center justify-center rounded-xl border bg-muted">
        <Waves className="size-5 text-muted-foreground" />
      </div>
      <div>
        <p className="text-[13px] font-medium">Stream the spec</p>
        <p className="mt-1 max-w-64 text-[12.5px] text-muted-foreground">
          The text is sent in small pieces. Each chunk shows up here as soon as the parser can split it.
        </p>
      </div>
    </div>
  );
}

type ChunkCardProps = {
  index: number;
  chunk: ArrivedChunk;
  previous?: ArrivedChunk;
};

function ChunkCard({ index, chunk, previous }: ChunkCardProps) {
  const { concepts, scenarios, unrecognized } = chunk.ast;
  const previousConcepts = previous?.ast.concepts ?? [];
  const conceptsAreNew = JSON.stringify(previousConcepts) !== JSON.stringify(concepts);
  const elapsed = `+${Math.round(chunk.elapsedMs)} ms`;
  const scenarioNoun = scenarios.length === 1 ? 'scenario' : 'scenarios';
  const conceptNoun = concepts.length === 1 ? 'concept' : 'concepts';

  return (
    <li className="animate-[chunk-in_220ms_ease-out] overflow-hidden rounded-lg border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b bg-muted/40 px-3 py-1.5">
        <span className="font-mono text-[12px] font-medium">chunk {index + 1}</span>
        <span className="font-mono text-[11px] text-muted-foreground tabular-nums">{elapsed}</span>
        <span className="ml-auto flex gap-1.5">
          <Badge>
            {concepts.length} {conceptNoun}
          </Badge>
          <Badge tone={scenarios.length > 0 ? 'info' : 'neutral'}>
            {scenarios.length} {scenarioNoun}
          </Badge>
          {unrecognized.length > 0 && <Badge tone="danger">{unrecognized.length} unrecognized</Badge>}
        </span>
      </div>
      <div className="space-y-2.5 px-3 py-2.5 text-[12.5px]">
        {concepts.length > 0 &&
          (conceptsAreNew ? (
            concepts.map((each, conceptIndex) => <ConceptBlock key={conceptIndex} concept={each} />)
          ) : (
            <p className="text-[12px] text-muted-foreground">Concepts already read, sent again.</p>
          ))}
        {scenarios.map((each, scenarioIndex) => (
          <ScenarioBlock key={scenarioIndex} scenario={each} />
        ))}
        {scenarios.length === 0 && concepts.length === 0 && unrecognized.length === 0 && (
          <p className="text-[12px] text-muted-foreground">Nothing new.</p>
        )}
        {unrecognized.length > 0 && (
          <div className="rounded-md border border-danger-line/30 bg-danger-soft px-2.5 py-2">
            <p className="mb-1 flex items-center gap-1.5 text-[12px] font-medium text-danger">
              <TriangleAlert className="size-3.5" /> Held back until the end
            </p>
            <ul className="font-mono text-[11.5px]">
              {unrecognized.map(({ line, text }) => (
                <li key={line} className="truncate whitespace-pre">
                  <span className="mr-2 text-danger tabular-nums">{line}</span>
                  {text}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </li>
  );
}

function ConceptBlock({ concept }: { concept: Concept }) {
  return (
    <div>
      <p className="mb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Concept</p>
      <p className="font-mono">
        {concept.signature.map((segment, index) =>
          segment.kind === 'param' ? (
            <span key={index} className="text-syntax-var">{`{${segment.name}}`}</span>
          ) : (
            <span key={index}>{segment.value}</span>
          ),
        )}
      </p>
      <StepList steps={concept.body.steps} />
    </div>
  );
}

function ScenarioBlock({ scenario }: { scenario: Scenario }) {
  return (
    <div>
      <p className="mb-1 font-medium">{scenario.name}</p>
      <StepList steps={scenario.body.steps} />
    </div>
  );
}

function StepList({ steps }: { steps: Step[] }) {
  return (
    <ol className="space-y-0.5 border-l pl-3 font-mono text-[12px] text-muted-foreground">
      {steps.map((step, index) => (
        <li key={index}>
          <StepText segments={step.text} />
          {step.substeps && <StepList steps={step.substeps.steps} />}
        </li>
      ))}
    </ol>
  );
}

function StepText({ segments }: { segments: Segment[] }) {
  return (
    <>
      {segments.map((segment, index) => {
        if (segment.kind === 'var') return <span key={index} className="text-syntax-var">{`{${segment.name}}`}</span>;
        if (segment.kind === 'literal') return <span key={index} className="text-syntax-literal">{`"${segment.value}"`}</span>;

        return (
          <span key={index} className="text-foreground/80">
            {segment.value}
          </span>
        );
      })}
    </>
  );
}
