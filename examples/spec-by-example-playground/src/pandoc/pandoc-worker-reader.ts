import type { SpecNode } from '@computerwwwizards/spec-by-example-parser';
import type { PandocLoadStep, PandocReply, PandocRequest } from './pandoc-protocol.ts';
import PandocWorker from './pandoc.worker.ts?worker';

export type PandocStatus = { kind: 'idle' } | PandocLoadStep;

export type PandocRead = { nodes: SpecNode[]; convertMs: number };

export type PandocWorkerReader = {
  getStatus: () => PandocStatus;
  subscribe: (onChange: () => void) => () => void;
  /** Starts the download the first time; later calls do nothing. */
  load: () => void;
  read: (specText: string) => Promise<PandocRead>;
  dispose: () => void;
};

type PendingRead = { resolve: (read: PandocRead) => void; reject: (reason: Error) => void };

/**
 * Owns the worker that runs Pandoc. Nothing is downloaded until `load` or
 * `read` is called, and `dispose` stops the worker so a later `load` starts
 * again from scratch.
 */
export function createPandocWorkerReader(): PandocWorkerReader {
  let worker: Worker | undefined;
  let status: PandocStatus = { kind: 'idle' };
  let nextId = 0;
  const listeners = new Set<() => void>();
  const pending = new Map<number, PendingRead>();

  const setStatus = (next: PandocStatus) => {
    status = next;
    for (const listener of listeners) listener();
  };

  const answer = (reply: PandocReply) => {
    if (reply.kind === 'load-step') {
      setStatus(reply.step);

      return;
    }
    const waiting = pending.get(reply.id);
    pending.delete(reply.id);
    if (reply.kind === 'read') waiting?.resolve({ nodes: reply.nodes, convertMs: reply.convertMs });
    else waiting?.reject(new Error(reply.reason));
  };

  const ensureWorker = (): Worker => {
    if (worker) return worker;
    const started = new PandocWorker({ name: 'pandoc' });
    started.addEventListener('message', (event: MessageEvent<PandocReply>) => answer(event.data));
    started.addEventListener('error', (event) => {
      const reason = event.message || 'the Pandoc worker stopped';
      setStatus({ kind: 'failed', reason });
    });
    worker = started;

    return started;
  };

  const send = (request: PandocRequest) => {
    const target = ensureWorker();
    target.postMessage(request);
  };

  return {
    getStatus: () => status,
    subscribe(onChange) {
      listeners.add(onChange);

      return () => listeners.delete(onChange);
    },
    load() {
      if (worker) return;
      send({ kind: 'load' });
    },
    read(specText) {
      nextId += 1;
      const id = nextId;
      const answered = new Promise<PandocRead>((resolve, reject) => pending.set(id, { resolve, reject }));
      send({ kind: 'read', id, specText });

      return answered;
    },
    dispose() {
      worker?.terminate();
      worker = undefined;
      const stopped = new Error('Pandoc was stopped');
      for (const waiting of pending.values()) waiting.reject(stopped);
      pending.clear();
      setStatus({ kind: 'idle' });
    },
  };
}
