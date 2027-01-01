import type {
  SpecLines,
  SpecListItem,
  SpecListOrder,
  SpecNode,
  SpecReader,
  SpecWord,
} from '@computerwwwizards/spec-by-example-parser';
import {
  isMap,
  isNode,
  isPair,
  isScalar,
  isSeq,
  type Pair,
  parseDocument,
  type Scalar,
  type YAMLMap,
} from 'yaml';

const enum SpecKey {
  Title = 'title',
  Description = 'description',
  Steps = 'steps',
  StepsAtOnce = 'steps at once',
  Name = 'name',
  Columns = 'columns',
  Rows = 'rows',
}

type YamlPair = Pair<unknown, unknown>;

type LinesOf = (...parts: unknown[]) => SpecLines;

/**
 * A key the reader does not know as structure is a label, written in lower
 * case: `scenarios` opens the section `Scenarios` and `loop` captions a table
 * `Loop: …`, so the same rules read YAML and Markdown. A name under a label,
 * like a scenario's, is kept as written.
 */
export function createYamlReader(): SpecReader {
  return (specText) => {
    const document = parseDocument(specText);
    const errorLines = new Set<number>();
    // YAML's own LineCounter misses the line breaks inside a token it could not read, so lines are counted here.
    const lineBreaks = specText.matchAll(/\r\n?|\n/g);
    const lineStarts = [0];
    for (const lineBreak of lineBreaks) lineStarts.push(lineBreak.index + lineBreak[0].length);
    const lineAt = (offset: number) => lineStarts.findLastIndex((start) => start <= offset) + 1;

    for (const { pos } of document.errors) {
      const [start, end] = pos;
      const lastOffset = Math.max(start, end - 1);
      for (let line = lineAt(start); line <= lineAt(lastOffset); line++) errorLines.add(line);
    }

    // A line YAML could not read stays out of every node, so it is reported even when its node reads.
    const linesOf: LinesOf = (...parts) => {
      const ranges = parts.flatMap(rangeOf);
      const lines = ranges.flatMap(([start, end]) => {
        const first = lineAt(start);
        const lastOffset = Math.max(start, end - 1);
        const last = lineAt(lastOffset);

        return Array.from({ length: last - first + 1 }, (_, offset) => first + offset);
      });

      return lines.filter((line) => !errorLines.has(line));
    };

    return toFeature(document.contents, linesOf);
  };
}

function rangeOf(part: unknown): [number, number][] {
  if (isPair(part)) {
    const keyRanges = rangeOf(part.key);
    const valueRanges = rangeOf(part.value);
    const [keyStart] = keyRanges[0] ?? valueRanges[0] ?? [];
    const [, valueEnd] = valueRanges.at(-1) ?? keyRanges.at(-1) ?? [];
    if (keyStart === undefined || valueEnd === undefined) return [];

    return [[keyStart, valueEnd]];
  }
  if (!isNode(part) || !part.range) return [];
  const [start, valueEnd] = part.range;

  return [[start, valueEnd]];
}

function toFeature(contents: unknown, linesOf: LinesOf): SpecNode[] {
  if (contents === null) return [];
  if (!isMap(contents)) return [{ kind: 'other', lines: linesOf(contents) }];

  return contents.items.flatMap((pair) => toFeatureNodes(pair, linesOf));
}

function toFeatureNodes(pair: YamlPair, linesOf: LinesOf): SpecNode[] {
  const { key, value } = pair;
  const keyText = textOf(key);

  if (keyText === SpecKey.Title && isScalar(value)) {
    const words = wordsOf(value);

    return [{ kind: 'title', words, lines: linesOf(pair) }];
  }
  if (keyText === SpecKey.Description) return toParagraphs(pair, linesOf);
  if (keyText === undefined || !isMap(value)) return [{ kind: 'other', lines: linesOf(pair) }];
  if (isTable(value)) return [toTable(pair, value, linesOf)];

  const label = toLabel(keyText);
  const words = toWords(label);
  const children = value.items.map((namedPair) => toNamedPart(namedPair, linesOf));

  return [{ kind: 'section', words, lines: linesOf(key), children }];
}

function toParagraphs(pair: YamlPair, linesOf: LinesOf): SpecNode[] {
  const { key, value } = pair;

  if (isScalar(value)) {
    const words = wordsOf(value);
    if (words.length === 0) return [{ kind: 'other', lines: linesOf(pair) }];

    return [{ kind: 'paragraph', words, lines: linesOf(pair) }];
  }
  if (!isSeq(value)) return [{ kind: 'other', lines: linesOf(pair) }];

  const keyLines = linesOf(key);
  const paragraphs = value.items.map((item): SpecNode => {
    const words = isScalar(item) ? wordsOf(item) : [];
    // A paragraph with no text is no paragraph, as in Markdown, so its line is reported.
    if (words.length === 0) return { kind: 'other', lines: linesOf(item) };

    return { kind: 'paragraph', words, lines: linesOf(item) };
  });
  const keyNode: SpecNode = { kind: 'other', lines: keyLines };
  // The key belongs to the first paragraph with text, so it is reported only when none has text.
  const firstIndex = paragraphs.findIndex(({ kind }) => kind === 'paragraph');
  if (firstIndex === -1) return [keyNode, ...paragraphs];

  return paragraphs.map((paragraph, index) =>
    index === firstIndex ? { ...paragraph, lines: [...keyLines, ...paragraph.lines] } : paragraph,
  );
}

/** A scenario or a concept: its name is the key, and what it holds is the value. */
function toNamedPart(pair: YamlPair, linesOf: LinesOf): SpecNode {
  const { key, value } = pair;
  const name = textOf(key);
  if (name === undefined) return { kind: 'other', lines: linesOf(pair) };
  if (isMap(value) && isTable(value)) return toTable(pair, value, linesOf);

  const words = toWords(name);
  if (!isMap(value)) return { kind: 'other', lines: linesOf(pair) };
  const children = toPartNodes(value, linesOf);

  return { kind: 'section', words, lines: linesOf(key), children };
}

function toPartNodes(part: YAMLMap<unknown, unknown>, linesOf: LinesOf): SpecNode[] {
  return part.items.map((pair): SpecNode => {
    const { key, value } = pair;
    const keyText = textOf(key);
    const order = listOrderOf(keyText);

    if (order && isSeq(value)) return toList(pair, order, value.items, linesOf);
    if (keyText !== undefined && isMap(value) && isTable(value)) return toTable(pair, value, linesOf);

    return { kind: 'other', lines: linesOf(pair) };
  });
}

function listOrderOf(keyText: string | undefined): SpecListOrder | undefined {
  if (keyText === SpecKey.Steps) return 'ordered';
  if (keyText === SpecKey.StepsAtOnce) return 'unordered';

  return undefined;
}

function toList(pair: YamlPair, order: SpecListOrder, stepItems: unknown[], linesOf: LinesOf): SpecNode {
  const keyLines = linesOf(pair.key);
  const itemsWithLines = stepItems.map((stepItem) => toListItem(stepItem, linesOf));
  const items = itemsWithLines.map(({ item }) => item);
  const labelLines = itemsWithLines.flatMap(({ labelLines }) => labelLines);
  const lines = [...keyLines, ...labelLines];

  return { kind: 'list', order, items, lines };
}

/**
 * A step is a text, or a one-key map whose key is the text and whose value
 * holds its own steps and tables. Anything else, an empty text included,
 * keeps no text, so the rules skip it and its lines are reported.
 */
function toListItem(stepItem: unknown, linesOf: LinesOf): { item: SpecListItem; labelLines: SpecLines } {
  if (isScalar(stepItem)) {
    const words = wordsOf(stepItem);
    const labelLines = words.length > 0 ? linesOf(stepItem) : [];

    return { item: { words, children: [] }, labelLines };
  }

  const [onlyPair, ...extraPairs] = isMap(stepItem) ? stepItem.items : [];
  const stepText = textOf(onlyPair?.key);
  const substeps = onlyPair?.value;
  if (!onlyPair || extraPairs.length > 0 || stepText === undefined || !isMap(substeps)) {
    const unread: SpecNode = { kind: 'other', lines: linesOf(stepItem) };

    return { item: { words: [], children: [unread] }, labelLines: [] };
  }

  const words = toWords(stepText);
  const children = toPartNodes(substeps, linesOf);

  return { item: { words, children }, labelLines: linesOf(onlyPair.key) };
}

function isTable(map: YAMLMap<unknown, unknown>): boolean {
  return map.has(SpecKey.Columns);
}

/**
 * A row whose cell count differs from the columns stays out, so its line is
 * reported instead of padded or cut, as in the Markdown readers.
 */
function toTable(pair: YamlPair, table: YAMLMap<unknown, unknown>, linesOf: LinesOf): SpecNode {
  const keyText = textOf(pair.key) ?? '';
  const namePair = findPair(table, SpecKey.Name);
  const columnsPair = findPair(table, SpecKey.Columns);
  const rowsPair = findPair(table, SpecKey.Rows);
  const name = textOf(namePair?.value);
  const header = cellsOf(columnsPair?.value);
  const rowNodes = isSeq(rowsPair?.value) ? rowsPair.value.items : [];
  if (name === undefined || header === undefined) return { kind: 'other', lines: linesOf(pair) };

  const fullRows = rowNodes.flatMap((rowNode) => {
    const cells = cellsOf(rowNode);

    return cells?.length === header.length ? [{ rowNode, cells }] : [];
  });
  const rows = fullRows.map(({ cells }) => cells);
  const rowLines = fullRows.flatMap(({ rowNode }) => linesOf(rowNode));
  const label = toLabel(keyText);
  const caption = `${label}: ${name}`;
  const headLines = linesOf(pair.key, namePair, columnsPair, rowsPair?.key);
  const lines = [...headLines, ...rowLines];

  return { kind: 'table', caption, header, rows, lines };
}

function findPair(map: YAMLMap<unknown, unknown>, key: SpecKey): YamlPair | undefined {
  return map.items.find((pair) => textOf(pair.key) === key);
}

function cellsOf(row: unknown): string[] | undefined {
  if (!isSeq(row)) return undefined;
  const cells = row.items.map(textOf);

  return cells.every((cell) => cell !== undefined) ? cells : undefined;
}

/** `source` is the text as written, so `50.00` stays `50.00` instead of becoming the number 50. */
function textOf(node: unknown): string | undefined {
  if (!isScalar(node)) return undefined;
  const scalar: Scalar = node;
  const value = scalar.value ?? '';

  return scalar.source ?? String(value);
}

function wordsOf(scalar: Scalar): SpecWord[] {
  const text = textOf(scalar) ?? '';

  return toWords(text);
}

function toWords(text: string): SpecWord[] {
  return text ? [{ kind: 'text', text }] : [];
}

function toLabel(keyText: string): string {
  const first = keyText.charAt(0);

  return first.toUpperCase() + keyText.slice(1);
}
