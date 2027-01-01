import { createPandocInstance, type PandocInstance } from 'pandoc-wasm/core';
import type { PandocLoadStep } from './pandoc-protocol.ts';

/**
 * The npm package pandoc-wasm 1.2.0 ships Pandoc 3.14 as one 62.5 MB
 * WebAssembly file. It is fetched from a public CDN instead of the site, and
 * its bytes must match the SHA-384 of the file in the npm tarball (whose own
 * sha512 npm checks), so a CDN can only serve that exact file.
 */
const enum PandocWasmFile {
  Sha384 = 'cVp2MJEMvH2R5ySYh2ByJvCGZ+CfgLAyOeX2AxERmJY3xxQrF+V6ibtnTpasrHMb',
  JsDelivrUrl = 'https://cdn.jsdelivr.net/npm/pandoc-wasm@1.2.0/src/pandoc.wasm',
  UnpkgUrl = 'https://unpkg.com/pandoc-wasm@1.2.0/src/pandoc.wasm',
}

const enum PandocWasmSize {
  Bytes = 62515002,
  /** Posting every network chunk would flood the page with messages it cannot paint. */
  ProgressStepBytes = 625150,
}

export type PandocConverter = {
  pandocVersion: string;
  /** Pandoc's JSON AST for the spec, with the line and column of each element. */
  toJson: (specText: string) => Promise<string>;
};

export async function loadPandoc(onStep: (step: PandocLoadStep) => void): Promise<PandocConverter> {
  const startedAt = performance.now();
  const mirrors: string[] = [PandocWasmFile.JsDelivrUrl, PandocWasmFile.UnpkgUrl];
  const failures: string[] = [];

  for (const mirror of mirrors) {
    try {
      const bytes = await downloadVerified(mirror, onStep);
      onStep({ kind: 'starting', mirror });
      const instance = await createPandocInstance(bytes);
      const converter = toConverter(instance);
      const loadMs = performance.now() - startedAt;
      onStep({ kind: 'ready', mirror, pandocVersion: converter.pandocVersion, loadMs });

      return converter;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      failures.push(`${hostOf(mirror)}: ${reason}`);
    }
  }

  const reason = failures.join('; ');
  onStep({ kind: 'failed', reason });
  throw new Error(reason);
}

function toConverter(instance: PandocInstance): PandocConverter {
  const pandocVersion = instance.query({ query: 'version' });
  const options = { from: 'commonmark+pipe_tables+sourcepos', to: 'json' };

  const toJson = async (specText: string) => {
    const { stdout, stderr } = await instance.convert(options, specText);
    if (stdout === '') throw new Error(stderr || 'Pandoc wrote nothing');

    return stdout;
  };

  return { pandocVersion, toJson };
}

async function downloadVerified(mirror: string, onStep: (step: PandocLoadStep) => void): Promise<Uint8Array<ArrayBuffer>> {
  const response = await fetch(mirror);
  if (!response.ok || !response.body) throw new Error(`answered HTTP ${response.status}`);

  const totalBytes: number = PandocWasmSize.Bytes;
  const bytes = new Uint8Array(totalBytes);
  const reader = response.body.getReader();
  let receivedBytes = 0;
  let reportedBytes = 0;
  onStep({ kind: 'downloading', mirror, receivedBytes, totalBytes });

  for (let read = await reader.read(); !read.done; read = await reader.read()) {
    const chunk = read.value;
    if (receivedBytes + chunk.length > totalBytes) throw new Error('sent more bytes than the pinned file has');
    bytes.set(chunk, receivedBytes);
    receivedBytes += chunk.length;
    if (receivedBytes - reportedBytes >= PandocWasmSize.ProgressStepBytes) {
      reportedBytes = receivedBytes;
      onStep({ kind: 'downloading', mirror, receivedBytes, totalBytes });
    }
  }
  if (receivedBytes !== totalBytes) throw new Error(`sent ${receivedBytes} of ${totalBytes} bytes`);

  onStep({ kind: 'verifying', mirror });
  const digest = await crypto.subtle.digest('SHA-384', bytes);
  const digestBytes = new Uint8Array(digest);
  const binary = String.fromCharCode(...digestBytes);
  const sha384 = btoa(binary);
  if (sha384 !== PandocWasmFile.Sha384) throw new Error(`SHA-384 ${sha384} is not the pinned file's`);

  return bytes;
}

function hostOf(url: string): string {
  return new URL(url).host;
}
