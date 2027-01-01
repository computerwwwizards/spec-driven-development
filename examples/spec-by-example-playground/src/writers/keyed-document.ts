import type { SpecWord } from '@computerwwwizards/spec-by-example-parser';
import { type DocumentItem, type DocumentNode, parseCaption, type SpecDocument, visibleText } from './spec-document.ts';

/**
 * The document the YAML and JSON readers share: keys name the parts, and a
 * part the keys cannot hold is kept as a comment, each format writing both
 * its own way.
 */
export type KeyedValue =
  | { kind: 'text'; text: string }
  | { kind: 'cells'; cells: string[] }
  | { kind: 'map'; entries: KeyedEntry[] }
  | { kind: 'list'; items: KeyedItem[] };

export type KeyedComment = { kind: 'comment'; texts: string[] };

export type KeyedEntry = { kind: 'entry'; key: string; value: KeyedValue } | KeyedComment;

/** `comments` are the lines of the item's own steps that it cannot hold, written right after it. */
export type KeyedItem = { kind: 'value'; value: Exclude<KeyedValue, { kind: 'list' }>; comments: string[] } | KeyedComment;

export const enum DocumentKey {
  Title = 'title',
  Description = 'description',
  Steps = 'steps',
  StepsAtOnce = 'steps at once',
  Name = 'name',
  Columns = 'columns',
  Rows = 'rows',
}

type Table = Extract<DocumentNode, { kind: 'table' }>;

/**
 * Paragraphs only as the description, sections only two deep, one key of
 * each name in a map. A text with an escaped `{` or `"` is a comment too,
 * since neither format has a way to mark it.
 */
export function toKeyedEntries({ nodes, sourceOf }: SpecDocument): KeyedEntry[] {
  const usedKeys = new Set<string>();
  const paragraphs = nodes.filter((node) => node.kind === 'paragraph');
  const [firstParagraph] = paragraphs;
  const entries: KeyedEntry[] = [];

  for (const node of nodes) {
    if (node.kind === 'paragraph') {
      if (node !== firstParagraph) continue;
      usedKeys.add(DocumentKey.Description);
      entries.push(toDescription(paragraphs));
      continue;
    }
    if (node.kind === 'title' && !usedKeys.has(DocumentKey.Title)) {
      usedKeys.add(DocumentKey.Title);
      const title = toText(visibleText(node.words));
      entries.push({ kind: 'entry', key: DocumentKey.Title, value: title });
      continue;
    }
    const entry = toTopEntry(node, sourceOf);
    const isTaken = !entry || usedKeys.has(entry.key) || entry.key === DocumentKey.Title || entry.key === DocumentKey.Description;
    if (isTaken) {
      entries.push(toComment(sourceOf(node)));
      continue;
    }
    usedKeys.add(entry.key);
    entries.push(entry);
  }

  return entries.filter((entry) => entry.kind === 'entry' || entry.texts.length > 0);
}

export function hasKeys(entries: readonly KeyedEntry[]): boolean {
  return entries.some(({ kind }) => kind === 'entry');
}

function toTopEntry(node: DocumentNode, sourceOf: SpecDocument['sourceOf']): Extract<KeyedEntry, { kind: 'entry' }> | undefined {
  if (node.kind === 'section') {
    const key = sectionKey(node.words);

    return key === undefined ? undefined : { kind: 'entry', key, value: toSectionMap(node, sourceOf) };
  }
  if (node.kind === 'table') {
    const key = tableKey(node);

    return key === undefined ? undefined : { kind: 'entry', key, value: toTableMap(node) };
  }

  return undefined;
}

function toDescription(paragraphs: DocumentNode[]): KeyedEntry {
  const texts = paragraphs.map((paragraph) => toText('words' in paragraph ? visibleText(paragraph.words) : ''));
  const [onlyText] = texts;
  if (texts.length === 1 && onlyText) return { kind: 'entry', key: DocumentKey.Description, value: onlyText };
  const items = texts.map((text): KeyedItem => ({ kind: 'value', value: text, comments: [] }));

  return { kind: 'entry', key: DocumentKey.Description, value: { kind: 'list', items } };
}

function toSectionMap(section: Extract<DocumentNode, { kind: 'section' }>, sourceOf: SpecDocument['sourceOf']): KeyedValue {
  const usedKeys = new Set<string>();
  const entries = section.children.map((child): KeyedEntry => {
    const childKey = child.kind === 'section' ? namedPartKey(child.words) : child.kind === 'table' ? tableKey(child) : undefined;
    if (childKey === undefined || usedKeys.has(childKey)) return toComment(sourceOf(child));
    usedKeys.add(childKey);
    if (child.kind === 'table') return { kind: 'entry', key: childKey, value: toTableMap(child) };
    const partEntries = child.kind === 'section' ? toPartEntries(child.children, sourceOf) : [];

    return { kind: 'entry', key: childKey, value: { kind: 'map', entries: partEntries } };
  });

  return { kind: 'map', entries };
}

/** The steps and tables a scenario, a concept or a step holds. */
function toPartEntries(children: readonly DocumentNode[], sourceOf: SpecDocument['sourceOf']): KeyedEntry[] {
  const usedKeys = new Set<string>();

  return children.map((child): KeyedEntry => {
    const key = child.kind === 'list' ? listKey(child.order) : child.kind === 'table' ? tableKey(child) : undefined;
    if (key === undefined || usedKeys.has(key)) return toComment(sourceOf(child));
    usedKeys.add(key);
    if (child.kind === 'table') return { kind: 'entry', key, value: toTableMap(child) };
    const items = child.kind === 'list' ? child.items.map((item) => toItem(item, sourceOf)) : [];

    return { kind: 'entry', key, value: { kind: 'list', items } };
  });
}

/** A step that holds steps or tables is a key whose value holds them; a step whose own parts all stay comments is a text. */
function toItem(item: DocumentItem, sourceOf: SpecDocument['sourceOf']): KeyedItem {
  const text = visibleText(item.words);
  if (text === '' || hasEscapedMark(item.words)) return toComment(sourceOf(item));
  const substeps = toPartEntries(item.children, sourceOf);
  if (hasKeys(substeps)) {
    const stepEntry: KeyedEntry = { kind: 'entry', key: text, value: { kind: 'map', entries: substeps } };

    return { kind: 'value', value: { kind: 'map', entries: [stepEntry] }, comments: [] };
  }
  const comments = substeps.flatMap((entry) => (entry.kind === 'comment' ? entry.texts : []));

  return { kind: 'value', value: toText(text), comments };
}

function toTableMap({ caption, header, rows }: Table): KeyedValue {
  const { name = '' } = parseCaption(caption) ?? {};
  const rowItems = rows.map((row): KeyedItem => ({ kind: 'value', value: { kind: 'cells', cells: row }, comments: [] }));
  const entries: KeyedEntry[] = [
    { kind: 'entry', key: DocumentKey.Name, value: toText(name) },
    { kind: 'entry', key: DocumentKey.Columns, value: { kind: 'cells', cells: header } },
    { kind: 'entry', key: DocumentKey.Rows, value: { kind: 'list', items: rowItems } },
  ];

  return { kind: 'map', entries };
}

function toComment(texts: string[]): KeyedComment {
  return { kind: 'comment', texts };
}

function toText(text: string): Extract<KeyedValue, { kind: 'text' }> {
  return { kind: 'text', text };
}

/** `scenarios` reads as the section `Scenarios`, so only a name with a capital first letter has a key. */
function sectionKey(words: readonly SpecWord[]): string | undefined {
  if (hasEscapedMark(words)) return undefined;
  const name = visibleText(words);

  return keyOfLabel(name);
}

function namedPartKey(words: readonly SpecWord[]): string | undefined {
  if (hasEscapedMark(words)) return undefined;
  const name = visibleText(words);

  return name === DocumentKey.Steps || name === DocumentKey.StepsAtOnce ? undefined : name;
}

function tableKey({ caption, header }: Table): string | undefined {
  const parsed = parseCaption(caption);
  if (!parsed || header.length === 0) return undefined;
  const key = keyOfLabel(parsed.label);

  return key === DocumentKey.Steps || key === DocumentKey.StepsAtOnce ? undefined : key;
}

function keyOfLabel(label: string): string | undefined {
  const first = label.charAt(0);
  const key = first.toLowerCase() + label.slice(1);
  const readBack = key.charAt(0).toUpperCase() + key.slice(1);

  return label !== '' && readBack === label ? key : undefined;
}

function listKey(order: Extract<DocumentNode, { kind: 'list' }>['order']): string {
  return order === 'ordered' ? DocumentKey.Steps : DocumentKey.StepsAtOnce;
}

function hasEscapedMark(words: readonly SpecWord[]): boolean {
  return words.some(({ kind, text }) => kind === 'escaped' && /[{"]/.test(text));
}
