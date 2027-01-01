import type { SpecAst } from '@computerwwwizards/spec-by-example-parser';
import { useEffect, useRef, useState } from 'react';
import type { ReaderId } from './reader-choice.ts';
import { toStream, type ParseSpecText, type StreamOptions } from './spec-stream.ts';

export type ArrivedChunk = {
  ast: SpecAst;
  elapsedMs: number;
  sentCharacters: number;
};

export type StreamStatus = 'idle' | 'running' | 'done';

/** Milliseconds since the first piece of the spec was sent. */
export type RunTiming = {
  reader: ReaderId;
  isFinished: boolean;
  chunkMs: number[];
  firstScenarioMs?: number;
  allBytesMs?: number;
  lastChunkMs?: number;
  /** One parse of the whole text, measured after the stream ends: the cost of waiting for the file. */
  parseOnceMs?: number;
};

export type StreamPace = { charactersPerTick: number; tickMs: number };

export type StreamStart = {
  specText: string;
  reader: ReaderId;
  parse: ParseSpecText;
  streamOptions: StreamOptions;
  pace: StreamPace;
};

export type StreamRun = {
  status: StreamStatus;
  chunks: ArrivedChunk[];
  sentCharacters: number;
  elapsedMs: number;
  /** The last finished (or running) run of each reader, kept to compare them. */
  timings: Partial<Record<ReaderId, RunTiming>>;
  start: (input: StreamStart) => void;
  stop: () => void;
  /** Stops and drops the timings too, for when the spec itself changed. */
  forget: () => void;
};

const enum Clock {
  /** Often enough for the timeline's cursor to move smoothly, rarely enough to stay cheap. */
  RefreshMs = 100,
}

/**
 * Plays a spec into `toStream` as if it came over a slow network, and
 * records when each chunk arrived. Starting again or unmounting cancels the
 * run in flight.
 */
export function useStreamRun(): StreamRun {
  const [status, setStatus] = useState<StreamStatus>('idle');
  const [chunks, setChunks] = useState<ArrivedChunk[]>([]);
  const [sentCharacters, setSentCharacters] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [timings, setTimings] = useState<Partial<Record<ReaderId, RunTiming>>>({});
  const runningRef = useRef<AbortController | null>(null);

  useEffect(() => () => runningRef.current?.abort(), []);

  const stop = () => {
    runningRef.current?.abort();
    runningRef.current = null;
    setStatus('idle');
    setChunks([]);
    setSentCharacters(0);
    setElapsedMs(0);
  };

  const forget = () => {
    stop();
    setTimings({});
  };

  const start = ({ specText, reader, parse, streamOptions, pace }: StreamStart) => {
    stop();
    const controller = new AbortController();
    const { signal } = controller;
    runningRef.current = controller;
    setStatus('running');

    const updateTiming = (change: (timing: RunTiming) => RunTiming) =>
      setTimings((previous) => {
        const current = previous[reader];

        return current ? { ...previous, [reader]: change(current) } : previous;
      });

    const emptyTiming: RunTiming = { reader, isFinished: false, chunkMs: [] };
    setTimings((previous) => ({ ...previous, [reader]: emptyTiming }));

    const play = async () => {
      const startedAt = performance.now();
      const sinceStart = () => performance.now() - startedAt;
      const clock = setInterval(() => setElapsedMs(sinceStart()), Clock.RefreshMs);
      signal.addEventListener('abort', () => clearInterval(clock), { once: true });
      let sent = 0;
      let lastChunkMs: number | undefined;

      const onSend = (count: number) => {
        sent = count;
        setSentCharacters(count);
        if (count < specText.length) return;
        const allBytesMs = sinceStart();
        updateTiming((timing) => ({ ...timing, allBytesMs }));
      };

      const parseStream = toStream(parse, streamOptions);
      const specStream = createTypingStream({ specText, ...pace, signal, onSend });

      try {
        for await (const ast of parseStream(specStream)) {
          if (signal.aborted) return;
          const chunkAt = sinceStart();
          lastChunkMs = chunkAt;
          const arrived: ArrivedChunk = { ast, elapsedMs: chunkAt, sentCharacters: sent };
          const bringsScenario = ast.scenarios.length > 0;
          setChunks((previous) => [...previous, arrived]);
          updateTiming((timing) => ({
            ...timing,
            chunkMs: [...timing.chunkMs, chunkAt],
            firstScenarioMs: timing.firstScenarioMs ?? (bringsScenario ? chunkAt : undefined),
          }));
        }
        const parseStartedAt = performance.now();
        await parse(specText);
        const parseOnceMs = performance.now() - parseStartedAt;
        if (signal.aborted) return;
        clearInterval(clock);
        setElapsedMs(sinceStart());
        updateTiming((timing) => ({ ...timing, isFinished: true, lastChunkMs, parseOnceMs }));
        setStatus('done');
      } catch (error) {
        clearInterval(clock);
        // Stopping errors the stream on purpose; any other error is a real failure.
        if (!signal.aborted) throw error;
      }
    };

    void play();
  };

  return { status, chunks, sentCharacters, elapsedMs, timings, start, stop, forget };
}

type TypingStreamInput = StreamPace & {
  specText: string;
  signal: AbortSignal;
  onSend: (sentCharacters: number) => void;
};

/**
 * Pieces arrive on their own clock, as from a network, so a slow reader
 * falls behind instead of slowing the sender down.
 */
function createTypingStream({
  specText,
  charactersPerTick,
  tickMs,
  signal,
  onSend,
}: TypingStreamInput): ReadableStream<string> {
  return new ReadableStream<string>({
    start(controller) {
      let sent = 0;
      let isClosed = false;

      const sendNext = () => {
        const piece = specText.slice(sent, sent + charactersPerTick);
        sent += piece.length;
        if (piece !== '') controller.enqueue(piece);
        onSend(sent);
        if (sent < specText.length) return;
        clearInterval(timer);
        isClosed = true;
        controller.close();
      };

      const timer = setInterval(sendNext, tickMs);

      signal.addEventListener(
        'abort',
        () => {
          clearInterval(timer);
          if (!isClosed) controller.error(signal.reason);
        },
        { once: true },
      );
    },
  });
}
