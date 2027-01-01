import { useEffect, useState, useSyncExternalStore } from 'react';
import { createPandocWorkerReader, type PandocWorkerReader, type PandocStatus } from './pandoc/pandoc-worker-reader.ts';

/**
 * Keeps one Pandoc reader for the component's life. Nothing is downloaded
 * until `wanted` turns true, and unmounting stops the worker.
 */
export function usePandocReader(wanted: boolean): { reader: PandocWorkerReader; status: PandocStatus } {
  const [reader] = useState(createPandocWorkerReader);
  const status = useSyncExternalStore(reader.subscribe, reader.getStatus);

  useEffect(() => {
    if (wanted) reader.load();
  }, [reader, wanted]);

  useEffect(() => () => reader.dispose(), [reader]);

  return { reader, status };
}
