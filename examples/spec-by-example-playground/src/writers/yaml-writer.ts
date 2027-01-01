import type { SpecWord } from '@computerwwwizards/spec-by-example-parser';
import { type DocumentItem, type DocumentNode, parseCaption, type SpecDocument, type SpecWriter, visibleText } from './spec-document.ts';

const enum YamlKey {
  Title = 'title',
  Description = 'description',
  Steps = 'steps',
  StepsAtOnce = 'steps at once',
}

const enum ScalarPlace {
  Block = 'block',
  Flow = 'flow',
}

type Table = Extract<DocumentNode, { kind: 'table' }>;

type Written = { lines: string[]; keyCount: number };

export function createYamlWriter(): SpecWriter {
  return { write, uncomment };
}

function uncomment(sourceLine: string): string {
  return sourceLine.replace(/^(\s*)#\s?/, '$1');
}

/**
 * YAML keeps fewer shapes than Markdown: paragraphs only as the description,
 * sections only two deep, one key of each name in a map. A part it cannot
 * keep, and a text with an escaped `{` or `"`, which YAML has no way to mark,
 * is carried as a comment so it stays in sight.
 */
function write({ nodes, sourceOf }: SpecDocument): string {
  const usedKeys = new Set<string>();
  const paragraphs = nodes.filter((node) => node.kind === 'paragraph');
  const [firstParagraph] = paragraphs;
  const chunks: string[][] = [];
  const addComments = (node: DocumentNode | DocumentItem, indent: number) => {
    const comments = writeComments(sourceOf(node), indent);
    if (comments.length > 0) chunks.push(comments);
  };

  for (const node of nodes) {
    if (node.kind === 'paragraph') {
      if (node !== firstParagraph) continue;
      usedKeys.add(YamlKey.Description);
      chunks.push(writeDescription(paragraphs));
      continue;
    }
    if (node.kind === 'title' && !usedKeys.has(YamlKey.Title)) {
      usedKeys.add(YamlKey.Title);
      const title = toScalar(visibleText(node.words), ScalarPlace.Block);
      chunks.push([`title: ${title}`]);
      continue;
    }
    const entry = writeTopEntry(node, sourceOf);
    if (!entry || usedKeys.has(entry.key) || entry.key === YamlKey.Title || entry.key === YamlKey.Description) {
      addComments(node, 0);
      continue;
    }
    usedKeys.add(entry.key);
    chunks.push(['', ...entry.lines]);
  }

  const lines = chunks.flat();
  const firstLine = lines.findIndex((line) => line !== '');
  const trimmed = lines.slice(Math.max(firstLine, 0));

  return trimmed.length === 0 ? '' : `${trimmed.join('\n')}\n`;
}

function writeTopEntry(node: DocumentNode, sourceOf: SpecDocument['sourceOf']): { key: string; lines: string[] } | undefined {
  if (node.kind === 'section') {
    const key = sectionKey(node.words);

    return key === undefined ? undefined : { key, lines: writeSection(node, key, sourceOf) };
  }
  if (node.kind === 'table') {
    const key = tableKey(node);

    return key === undefined ? undefined : { key, lines: writeTable(node, key, 0) };
  }

  return undefined;
}

function writeDescription(paragraphs: DocumentNode[]): string[] {
  const texts = paragraphs.map((paragraph) => ('words' in paragraph ? visibleText(paragraph.words) : ''));
  const scalars = texts.map((text) => toScalar(text, ScalarPlace.Block));
  const [onlyScalar] = scalars;
  if (scalars.length === 1) return [`description: ${onlyScalar}`];
  const items = scalars.map((scalar) => `  - ${scalar}`);

  return ['description:', ...items];
}

function writeSection(section: Extract<DocumentNode, { kind: 'section' }>, key: string, sourceOf: SpecDocument['sourceOf']): string[] {
  const usedKeys = new Set<string>();
  const parts = section.children.map((child): Written => {
    const childKey = child.kind === 'section' ? namedPartKey(child.words) : child.kind === 'table' ? tableKey(child) : undefined;
    if (childKey === undefined || usedKeys.has(childKey)) return { lines: writeComments(sourceOf(child), 2), keyCount: 0 };
    usedKeys.add(childKey);
    if (child.kind === 'table') return { lines: writeTable(child, childKey, 2), keyCount: 1 };
    const named = child.kind === 'section' ? writePartNodes(child.children, 4, sourceOf) : { lines: [], keyCount: 0 };
    const head = `  ${toKey(childKey)}:${named.keyCount === 0 ? ' {}' : ''}`;

    return { lines: [head, ...named.lines], keyCount: 1 };
  });
  const hasNamedParts = parts.some(({ keyCount }) => keyCount > 0);
  const head = `${toKey(key)}:${hasNamedParts ? '' : ' {}'}`;
  let seenNamedPart = false;
  const body = parts.flatMap(({ lines, keyCount }) => {
    const spaced = keyCount > 0 && seenNamedPart;
    if (keyCount > 0) seenNamedPart = true;

    return spaced ? ['', ...lines] : lines;
  });

  return [head, ...body];
}

/** The steps and tables a scenario, a concept or a step holds. */
function writePartNodes(children: readonly DocumentNode[], indent: number, sourceOf: SpecDocument['sourceOf']): Written {
  const pad = ' '.repeat(indent);
  const usedKeys = new Set<string>();
  let keyCount = 0;
  const lines = children.flatMap((child) => {
    const key = child.kind === 'list' ? listKey(child.order) : child.kind === 'table' ? tableKey(child) : undefined;
    if (key === undefined || usedKeys.has(key)) return writeComments(sourceOf(child), indent);
    usedKeys.add(key);
    keyCount++;
    if (child.kind === 'table') return writeTable(child, key, indent);
    const items = child.kind === 'list' ? child.items.flatMap((item) => writeItem(item, indent + 2, sourceOf)) : [];

    return [`${pad}${key}:`, ...items];
  });

  return { lines, keyCount };
}

function writeItem(item: DocumentItem, indent: number, sourceOf: SpecDocument['sourceOf']): string[] {
  const pad = ' '.repeat(indent);
  const text = visibleText(item.words);
  if (text === '' || hasEscapedMark(item.words)) return writeComments(sourceOf(item), indent);
  const substeps = writePartNodes(item.children, indent + 4, sourceOf);
  if (substeps.keyCount > 0) {
    const key = toKey(text);

    return [`${pad}- ${key}:`, ...substeps.lines];
  }
  const scalar = toScalar(text, ScalarPlace.Block);
  const commentLines = substeps.lines.map((line) => line.slice(2));

  return [`${pad}- ${scalar}`, ...commentLines];
}

function writeTable({ caption, header, rows }: Table, key: string, indent: number): string[] {
  const pad = ' '.repeat(indent);
  const { name = '' } = parseCaption(caption) ?? {};
  const nameScalar = toScalar(name, ScalarPlace.Block);
  const columns = toFlowSequence(header);
  const rowLines = rows.map((row) => `${pad}    - ${toFlowSequence(row)}`);
  const rowsLine = rows.length === 0 ? `${pad}  rows: []` : `${pad}  rows:`;

  return [`${pad}${toKey(key)}:`, `${pad}  name: ${nameScalar}`, `${pad}  columns: ${columns}`, rowsLine, ...rowLines];
}

function writeComments(texts: string[], indent: number): string[] {
  const pad = ' '.repeat(indent);

  return texts.map((text) => `${pad}# ${text}`);
}

function toFlowSequence(cells: readonly string[]): string {
  const scalars = cells.map((cell) => toScalar(cell, ScalarPlace.Flow));

  return `[${scalars.join(', ')}]`;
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

  return name === YamlKey.Steps || name === YamlKey.StepsAtOnce ? undefined : name;
}

function tableKey({ caption, header }: Table): string | undefined {
  const parsed = parseCaption(caption);
  if (!parsed || header.length === 0) return undefined;
  const key = keyOfLabel(parsed.label);

  return key === YamlKey.Steps || key === YamlKey.StepsAtOnce ? undefined : key;
}

function keyOfLabel(label: string): string | undefined {
  const first = label.charAt(0);
  const key = first.toLowerCase() + label.slice(1);
  const readBack = key.charAt(0).toUpperCase() + key.slice(1);

  return label !== '' && readBack === label ? key : undefined;
}

function listKey(order: Extract<DocumentNode, { kind: 'list' }>['order']): string {
  return order === 'ordered' ? YamlKey.Steps : YamlKey.StepsAtOnce;
}

function hasEscapedMark(words: readonly SpecWord[]): boolean {
  return words.some(({ kind, text }) => kind === 'escaped' && /[{"]/.test(text));
}

function toKey(text: string): string {
  return toScalar(text, ScalarPlace.Block);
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
