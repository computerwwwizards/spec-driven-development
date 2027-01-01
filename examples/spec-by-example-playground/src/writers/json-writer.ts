import { type KeyedEntry, type KeyedItem, type KeyedValue, toKeyedEntries } from './keyed-document.ts';
import type { SpecDocument, SpecWriter } from './spec-document.ts';

const enum JsonComment {
  Key = '//',
}

export function createJsonWriter(): SpecWriter {
  return { write, uncomment };
}

/**
 * JSON has no comments, so a line it cannot hold is the string of a `"//"`
 * entry, or of a `{ "//": … }` item in a list: no rule reads the key `//`, so
 * the line is reported, and it is still JSON.
 */
function uncomment(sourceLine: string): string {
  const commentEntry = /^(\s*)\{?\s*"\/\/"\s*:\s*("(?:[^"\\]|\\.)*")\s*\}?\s*,?\s*$/.exec(sourceLine);
  if (!commentEntry) return sourceLine;
  const [, indent = '', quoted = '""'] = commentEntry;
  const text: unknown = JSON.parse(quoted);

  return `${indent}${String(text)}`;
}

function write(document: SpecDocument): string {
  const entries = toKeyedEntries(document);
  if (entries.length === 0) return '';
  const body = writeMembers(entries.flatMap(toMembers), 2);

  return `${['{', ...body, '}'].join('\n')}\n`;
}

/** Each member of an object or a list is its lines without the comma that joins it to the next. */
function writeMembers(members: readonly string[][], indent: number): string[] {
  const pad = ' '.repeat(indent);
  const lastIndex = members.length - 1;

  return members.flatMap((lines, index) => {
    const indented = lines.map((line) => `${pad}${line}`);
    if (index === lastIndex) return indented;
    const last = indented.pop() ?? '';

    return [...indented, `${last},`];
  });
}

function toMembers(entry: KeyedEntry): string[][] {
  if (entry.kind === 'comment') return entry.texts.map((text) => [`${toString(JsonComment.Key)}: ${toString(text)}`]);
  const [first = '', ...rest] = writeValue(entry.value);

  return [[`${toString(entry.key)}: ${first}`, ...rest]];
}

function toItemMembers(item: KeyedItem): string[][] {
  const commentItem = (text: string) => [`{ ${toString(JsonComment.Key)}: ${toString(text)} }`];
  if (item.kind === 'comment') return item.texts.map(commentItem);
  const comments = item.comments.map(commentItem);

  return [writeValue(item.value), ...comments];
}

function writeValue(value: KeyedValue): string[] {
  switch (value.kind) {
    case 'text':
      return [toString(value.text)];
    case 'cells':
      return [writeCells(value.cells)];
    case 'map': {
      if (value.entries.length === 0) return ['{}'];
      const members = value.entries.flatMap(toMembers);

      return ['{', ...writeMembers(members, 2), '}'];
    }
    case 'list': {
      if (value.items.length === 0) return ['[]'];
      const members = value.items.flatMap(toItemMembers);

      return ['[', ...writeMembers(members, 2), ']'];
    }
  }
}

/** A cell that JSON reads as a number is written as one, as people write tables of numbers; the reader keeps it as written. */
function writeCells(cells: readonly string[]): string {
  const written = cells.map((cell) => (/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(cell) ? cell : toString(cell)));

  return `[${written.join(', ')}]`;
}

function toString(text: string): string {
  return JSON.stringify(text);
}
