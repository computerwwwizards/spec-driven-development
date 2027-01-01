import type { SpecAst } from '@computerwwwizards/spec-by-example-parser';
import { useEffect, useRef, useState } from 'react';
import type { ParseStream } from './spec-stream.ts';

export type ArrivedChunk = {
  ast: SpecAst;
  elapsedMs: number;
  sentCharacters: number;
};

export type StreamStatus = 'idle' | 'running' | 'done';

export type StreamStart = {
  specText: string;
  parseStream: ParseStream;
  charactersPerTick: number;
  tickMs: number;
};

export type StreamRun = {
  status: StreamStatus;
  chunks: ArrivedChunk[];
  sentCharacters: number;
  start: (input: StreamStart) => void;
  reset: () => void;
};

/**
 * Plays a spec into a parse stream as if it came over a slow network, and
 * collects each chunk with the time it arrived. Starting again or unmounting
 * cancels the run in flight.
 */
export function useStreamRun(): StreamRun {
  const [status, setStatus] = useState<StreamStatus>('idle');
  const [chunks, setChunks] = useState<ArrivedChunk[]>([]);
  const [sentCharacters, setSentCharacters] = useState(0);
  const runningRef = useRef<AbortController | null>(null);

  useEffect(() => () => runningRef.current?.abort(), []);

  const reset = () => {
    runningRef.current?.abort();
    runningRef.current = null;
    setStatus('idle');
    setChunks([]);
    setSentCharacters(0);
  };

  const start = ({ specText, parseStream, charactersPerTick, tickMs }: StreamStart) => {
    reset();
    const controller = new AbortController();
    const { signal } = controller;
    runningRef.current = controller;
    setStatus('running');

    const play = async () => {
      let sent = 0;
      const onSend = (count: number) => {
        sent = count;
        setSentCharacters(count);
      };
      const specStream = createTypingStream({ specText, charactersPerTick, tickMs, signal, onSend });
      const startedAt = performance.now();

      for await (const ast of parseStream(specStream)) {
        if (signal.aborted) return;
        const elapsedMs = performance.now() - startedAt;
        const arrived: ArrivedChunk = { ast, elapsedMs, sentCharacters: sent };
        setChunks((previous) => [...previous, arrived]);
      }
      if (!signal.aborted) setStatus('done');
    };

    void play();
  };

  return { status, chunks, sentCharacters, start, reset };
}

type TypingStreamInput = {
  specText: string;
  charactersPerTick: number;
  tickMs: number;
  signal: AbortSignal;
  onSend: (sentCharacters: number) => void;
};

function createTypingStream({
  specText,
  charactersPerTick,
  tickMs,
  signal,
  onSend,
}: TypingStreamInput): ReadableStream<string> {
  let sent = 0;

  return new ReadableStream<string>({
    async pull(controller) {
      await wait(tickMs);
      if (signal.aborted || sent >= specText.length) {
        controller.close();

        return;
      }
      const piece = specText.slice(sent, sent + charactersPerTick);
      sent += piece.length;
      onSend(sent);
      controller.enqueue(piece);
    },
  });
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
