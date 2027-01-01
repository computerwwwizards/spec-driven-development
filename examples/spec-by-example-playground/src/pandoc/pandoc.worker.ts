import type { SpecReader } from '@computerwwwizards/spec-by-example-parser';
import { loadPandoc } from './load-pandoc.ts';
import type { PandocReply, PandocRequest } from './pandoc-protocol.ts';

/**
 * Pandoc converts synchronously once loaded, for up to tens of milliseconds a
 * call, and streaming calls it once per line, so it runs here instead of on
 * the page's thread.
 */
function servePandoc() {
  let loading: Promise<SpecReader> | undefined;
  const post = (reply: PandocReply) => self.postMessage(reply);

  const load = () => {
    loading ??= loadPandoc((step) => post({ kind: 'load-step', step }));

    return loading;
  };

  const read = async (id: number, specText: string) => {
    try {
      const readSpec = await load();
      const startedAt = performance.now();
      const nodes = readSpec(specText);
      const convertMs = performance.now() - startedAt;
      post({ kind: 'read', id, nodes, convertMs });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      post({ kind: 'read-failed', id, reason });
    }
  };

  self.addEventListener('message', (event: MessageEvent<PandocRequest>) => {
    const request = event.data;
    if (request.kind === 'load') {
      // A failed load is already posted as a step, so the rejection has nothing left to say.
      load().catch(() => undefined);

      return;
    }
    void read(request.id, request.specText);
  });
}

servePandoc();
