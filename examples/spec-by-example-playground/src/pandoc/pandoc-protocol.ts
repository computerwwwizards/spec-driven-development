import type { SpecNode } from '@computerwwwizards/spec-by-example-parser';

export type PandocRequest = { kind: 'load' } | { kind: 'read'; id: number; specText: string };

export type PandocLoadStep =
  | { kind: 'downloading'; mirror: string; receivedBytes: number; totalBytes: number }
  | { kind: 'verifying'; mirror: string }
  | { kind: 'starting'; mirror: string }
  | { kind: 'ready'; mirror: string; pandocVersion: string; loadMs: number }
  | { kind: 'failed'; reason: string };

export type PandocReply =
  | { kind: 'load-step'; step: PandocLoadStep }
  | { kind: 'read'; id: number; nodes: SpecNode[]; convertMs: number }
  | { kind: 'read-failed'; id: number; reason: string };
