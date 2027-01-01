import { DocumentKey, hasKeys, type KeyedEntry, type KeyedItem, toKeyedEntries } from './keyed-document.ts';
import type { SpecDocument, SpecWriter } from './spec-document.ts';

const enum ScalarPlace {
  Block = 'block',
  Flow = 'flow',
}

export function createYamlWriter(): SpecWriter {
  return { write, uncomment };
}

function uncomment(sourceLine: string): string {
  return sourceLine.replace(/^(\s*)#\s?/, '$1');
}

/** A blank line sets apart each part under the title and each scenario or concept, as people write YAML by hand. */
function write(document: SpecDocument): string {
  const entries = toKeyedEntries(document);
  const lines = entries.flatMap((entry) => {
    const isHeading = entry.kind === 'comment' || entry.key === DocumentKey.Title || entry.key === DocumentKey.Description;
    const written = writeEntry(entry, 0);

    return isHeading ? written : ['', ...written];
  });
  const firstLine = lines.findIndex((line) => line !== '');
  const trimmed = lines.slice(Math.max(firstLine, 0));

  return trimmed.length === 0 ? '' : `${trimmed.join('\n')}\n`;
}

function writeEntry(entry: KeyedEntry, indent: number): string[] {
  const pad = ' '.repeat(indent);
  if (entry.kind === 'comment') return writeComments(entry.texts, indent);
  const key = toScalar(entry.key, ScalarPlace.Block);
  const { value } = entry;

  switch (value.kind) {
    case 'text':
      return [`${pad}${key}: ${toScalar(value.text, ScalarPlace.Block)}`];
    case 'cells':
      return [`${pad}${key}: ${toFlowSequence(value.cells)}`];
    case 'map': {
      const spaced = indent === 0;
      const body = writeMapBody(value.entries, indent + 2, spaced);

      return [`${pad}${key}:${hasKeys(value.entries) ? '' : ' {}'}`, ...body];
    }
    case 'list': {
      const items = value.items.flatMap((item) => writeItem(item, indent + 2));

      return [`${pad}${key}:${value.items.length === 0 ? ' []' : ''}`, ...items];
    }
  }
}

/** `spaced` puts a blank line between the scenarios or concepts of a section. */
function writeMapBody(entries: readonly KeyedEntry[], indent: number, spaced: boolean): string[] {
  let seenKey = false;

  return entries.flatMap((entry) => {
    const written = writeEntry(entry, indent);
    if (entry.kind === 'comment') return written;
    const apart = spaced && seenKey;
    seenKey = true;

    return apart ? ['', ...written] : written;
  });
}

function writeItem(item: KeyedItem, indent: number): string[] {
  const pad = ' '.repeat(indent);
  if (item.kind === 'comment') return writeComments(item.texts, indent);
  const { value, comments } = item;
  const trailing = writeComments(comments, indent + 2);

  switch (value.kind) {
    case 'text':
      return [`${pad}- ${toScalar(value.text, ScalarPlace.Block)}`, ...trailing];
    case 'cells':
      return [`${pad}- ${toFlowSequence(value.cells)}`, ...trailing];
    case 'map': {
      const [first, ...rest] = value.entries.flatMap((entry) => writeEntry(entry, indent + 2));

      return [`${pad}- ${(first ?? '').trimStart()}`, ...rest, ...trailing];
    }
  }
}

function writeComments(texts: readonly string[], indent: number): string[] {
  const pad = ' '.repeat(indent);

  return texts.map((text) => `${pad}# ${text}`);
}

function toFlowSequence(cells: readonly string[]): string {
  const scalars = cells.map((cell) => toScalar(cell, ScalarPlace.Flow));

  return `[${scalars.join(', ')}]`;
}

/**
 * A plain scalar only where YAML reads it back as the same text; quoted
 * otherwise. The reader keeps a scalar as written, so `50.00` stays plain.
 */
function toScalar(text: string, place: ScalarPlace): string {
  const startsWithIndicator = /^[-?:,[\]{}#&*!|>'"%@`]/.test(text);
  const breaksMapping = /: |:$| #|\t/.test(text);
  const breaksFlow = place === ScalarPlace.Flow && /[,[\]{}]/.test(text);
  const isPlain = text !== '' && text === text.trim() && !startsWithIndicator && !breaksMapping && !breaksFlow;
  if (isPlain) return text;
  const quoted = text.replaceAll("'", "''");

  return `'${quoted}'`;
}
