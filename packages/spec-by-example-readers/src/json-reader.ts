import type {
  SpecLines,
  SpecListItem,
  SpecListOrder,
  SpecNode,
  SpecReader,
  SpecWord,
} from '@computerwwwizards/spec-by-example-parser';
import { type Node as JsonNode, type ParseError, type ParseOptions, parseTree } from 'jsonc-parser';

const enum SpecKey {
  Title = 'title',
  Description = 'description',
  Steps = 'steps',
  StepsAtOnce = 'steps at once',
  Name = 'name',
  Columns = 'columns',
  Rows = 'rows',
}

type ScalarNode = JsonNode & { type: 'string' | 'number' | 'boolean' | 'null' };

type JsonSource = {
  linesOf: (...parts: (JsonNode | undefined)[]) => SpecLines;
  /** The lines of a container's brackets that hold nothing else, so they go with the part the container makes. */
  bracketLinesOf: (container: JsonNode | undefined) => SpecLines;
  textOf: (node: JsonNode | undefined) => string | undefined;
};

/**
 * Reads the same document as the YAML reader: a key the reader does not know
 * as structure is a label, written in lower case, so `scenarios` opens the
 * section `Scenarios` and `loop` captions a table `Loop: …`, and the same
 * rules read JSON and Markdown.
 */
export function createJsonReader(): SpecReader {
  return (specText) => {
    const parseOptions: ParseOptions = { disallowComments: true, allowTrailingComma: false, allowEmptyContent: true };
    const errors: ParseError[] = [];
    const root = parseTree(specText, errors, parseOptions);
    const source = createJsonSource(specText, errors);

    return toFeature(root, source);
  };
}

function createJsonSource(specText: string, errors: ParseError[]): JsonSource {
  const lineBreaks = specText.matchAll(/\r\n?|\n/g);
  const lineStarts = [0];
  for (const lineBreak of lineBreaks) lineStarts.push(lineBreak.index + lineBreak[0].length);
  const lineAt = (offset: number) => lineStarts.findLastIndex((start) => start <= offset) + 1;
  const linesBetween = (start: number, end: number) => {
    const first = lineAt(start);
    const lastOffset = Math.max(start, end - 1);
    const last = lineAt(lastOffset);

    return Array.from({ length: last - first + 1 }, (_, index) => first + index);
  };

  const errorLineList = errors.flatMap(({ offset, length }) => linesBetween(offset, offset + length));
  const errorLines = new Set(errorLineList);
  const isRead = (line: number) => !errorLines.has(line);
  const sourceLines = specText.split(/\r\n?|\n/);
  const holdsOnlyBrackets = (line: number) => /^[\s[\]{},]*$/.test(sourceLines[line - 1] ?? '');

  // A line JSON could not read stays out of every node, so it is reported even when its node reads.
  const linesOf: JsonSource['linesOf'] = (...parts) => {
    const lines = parts.flatMap((part) => (part ? linesBetween(part.offset, part.offset + part.length) : []));

    return lines.filter(isRead);
  };

  const bracketLinesOf: JsonSource['bracketLinesOf'] = (container) => {
    if (!container) return [];
    const openingLine = lineAt(container.offset);
    const closingOffset = container.offset + container.length - 1;
    const closingLine = lineAt(closingOffset);
    const bracketLines = new Set([openingLine, closingLine]);
    const lines = [...bracketLines];

    return lines.filter((line) => isRead(line) && holdsOnlyBrackets(line));
  };

  /** A number keeps the text as written, so `50.00` stays `50.00` instead of becoming 50. */
  const textOf: JsonSource['textOf'] = (node) => {
    if (node?.type === 'string') return String(node.value);
    if (!isScalar(node)) return undefined;
    const end = node.offset + node.length;

    return specText.slice(node.offset, end);
  };

  return { linesOf, bracketLinesOf, textOf };
}

function toFeature(root: JsonNode | undefined, source: JsonSource): SpecNode[] {
  if (!root) return [];
  if (root.type !== 'object') return [{ kind: 'other', lines: source.linesOf(root) }];

  const rootBracketLines = source.bracketLinesOf(root);
  const properties = root.children ?? [];
  const [first, ...rest] = properties.flatMap((property) => toFeatureNodes(property, source));
  if (!first) return [{ kind: 'other', lines: rootBracketLines }];
  const firstLines = [...rootBracketLines, ...first.lines];

  return [{ ...first, lines: firstLines }, ...rest];
}

function toFeatureNodes(property: JsonNode, source: JsonSource): SpecNode[] {
  const [key, value] = property.children ?? [];
  const keyText = source.textOf(key);

  if (keyText === SpecKey.Title && isScalar(value)) {
    const words = wordsOf(value, source);

    return [{ kind: 'title', words, lines: source.linesOf(property) }];
  }
  if (keyText === SpecKey.Description) return toParagraphs(property, source);
  if (keyText === undefined || value?.type !== 'object') return [{ kind: 'other', lines: source.linesOf(property) }];
  if (isTable(value, source)) return [toTable(property, value, source)];

  const label = toLabel(keyText);
  const words = toWords(label);
  const namedParts = value.children ?? [];
  const children = namedParts.map((namedPart) => toNamedPart(namedPart, source));
  const lines = [...source.linesOf(key), ...source.bracketLinesOf(value)];

  return [{ kind: 'section', words, lines, children }];
}

function toParagraphs(property: JsonNode, source: JsonSource): SpecNode[] {
  const [key, value] = property.children ?? [];

  if (isScalar(value)) {
    const words = wordsOf(value, source);
    if (words.length === 0) return [{ kind: 'other', lines: source.linesOf(property) }];

    return [{ kind: 'paragraph', words, lines: source.linesOf(property) }];
  }
  if (value?.type !== 'array') return [{ kind: 'other', lines: source.linesOf(property) }];

  const keyLines = [...source.linesOf(key), ...source.bracketLinesOf(value)];
  const items = value.children ?? [];
  const paragraphs = items.map((item): SpecNode => {
    const words = isScalar(item) ? wordsOf(item, source) : [];
    // A paragraph with no text is no paragraph, as in Markdown, so its line is reported.
    if (words.length === 0) return { kind: 'other', lines: source.linesOf(item) };

    return { kind: 'paragraph', words, lines: source.linesOf(item) };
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
function toNamedPart(property: JsonNode, source: JsonSource): SpecNode {
  const [key, value] = property.children ?? [];
  const name = source.textOf(key);
  if (name === undefined || value?.type !== 'object') return { kind: 'other', lines: source.linesOf(property) };
  if (isTable(value, source)) return toTable(property, value, source);

  const words = toWords(name);
  const children = toPartNodes(value, source);
  const lines = [...source.linesOf(key), ...source.bracketLinesOf(value)];

  return { kind: 'section', words, lines, children };
}

function toPartNodes(part: JsonNode, source: JsonSource): SpecNode[] {
  const properties = part.children ?? [];

  return properties.map((property): SpecNode => {
    const [key, value] = property.children ?? [];
    const keyText = source.textOf(key);
    const order = listOrderOf(keyText);

    if (order && value?.type === 'array') return toList(property, order, value, source);
    if (keyText !== undefined && value?.type === 'object' && isTable(value, source)) {
      return toTable(property, value, source);
    }

    return { kind: 'other', lines: source.linesOf(property) };
  });
}

function listOrderOf(keyText: string | undefined): SpecListOrder | undefined {
  if (keyText === SpecKey.Steps) return 'ordered';
  if (keyText === SpecKey.StepsAtOnce) return 'unordered';

  return undefined;
}

function toList(property: JsonNode, order: SpecListOrder, stepArray: JsonNode, source: JsonSource): SpecNode {
  const [key] = property.children ?? [];
  const keyLines = [...source.linesOf(key), ...source.bracketLinesOf(stepArray)];
  const stepItems = stepArray.children ?? [];
  const itemsWithLines = stepItems.map((stepItem) => toListItem(stepItem, source));
  const items = itemsWithLines.map(({ item }) => item);
  const labelLines = itemsWithLines.flatMap(({ labelLines }) => labelLines);
  const lines = [...keyLines, ...labelLines];

  return { kind: 'list', order, items, lines };
}

/**
 * A step is a text, or a one-key object whose key is the text and whose value
 * holds its own steps and tables. Anything else, an empty text included,
 * keeps no text, so the rules skip it and its lines are reported.
 */
function toListItem(stepItem: JsonNode, source: JsonSource): { item: SpecListItem; labelLines: SpecLines } {
  if (isScalar(stepItem)) {
    const words = wordsOf(stepItem, source);
    const labelLines = words.length > 0 ? source.linesOf(stepItem) : [];

    return { item: { words, children: [] }, labelLines };
  }

  const [onlyProperty, ...extraProperties] = stepItem.type === 'object' ? (stepItem.children ?? []) : [];
  const [key, substeps] = onlyProperty?.children ?? [];
  const stepText = source.textOf(key);
  if (extraProperties.length > 0 || stepText === undefined || substeps?.type !== 'object') {
    const unread: SpecNode = { kind: 'other', lines: source.linesOf(stepItem) };

    return { item: { words: [], children: [unread] }, labelLines: [] };
  }

  const words = toWords(stepText);
  const children = toPartNodes(substeps, source);
  const labelLines = [...source.linesOf(key), ...source.bracketLinesOf(stepItem), ...source.bracketLinesOf(substeps)];

  return { item: { words, children }, labelLines };
}

function isTable(object: JsonNode, source: JsonSource): boolean {
  return findProperty(object, SpecKey.Columns, source) !== undefined;
}

/**
 * A row whose cell count differs from the columns stays out, so its line is
 * reported instead of padded or cut, as in the Markdown readers.
 */
function toTable(property: JsonNode, table: JsonNode, source: JsonSource): SpecNode {
  const [key] = property.children ?? [];
  const keyText = source.textOf(key) ?? '';
  const nameProperty = findProperty(table, SpecKey.Name, source);
  const columnsProperty = findProperty(table, SpecKey.Columns, source);
  const rowsProperty = findProperty(table, SpecKey.Rows, source);
  const [, nameNode] = nameProperty?.children ?? [];
  const [, columnsNode] = columnsProperty?.children ?? [];
  const [rowsKey, rowsNode] = rowsProperty?.children ?? [];
  const name = source.textOf(nameNode);
  const header = cellsOf(columnsNode, source);
  if (name === undefined || header === undefined) return { kind: 'other', lines: source.linesOf(property) };

  const rowNodes = rowsNode?.type === 'array' ? (rowsNode.children ?? []) : [];
  const fullRows = rowNodes.flatMap((rowNode) => {
    const cells = cellsOf(rowNode, source);

    return cells?.length === header.length ? [{ rowNode, cells }] : [];
  });
  const rows = fullRows.map(({ cells }) => cells);
  const rowLines = fullRows.flatMap(({ rowNode }) => source.linesOf(rowNode));
  const label = toLabel(keyText);
  const caption = `${label}: ${name}`;
  const headLines = source.linesOf(key, nameProperty, columnsProperty, rowsKey);
  const bracketLines = [...source.bracketLinesOf(table), ...source.bracketLinesOf(rowsNode)];
  const lines = [...headLines, ...bracketLines, ...rowLines];

  return { kind: 'table', caption, header, rows, lines };
}

function findProperty(object: JsonNode, key: SpecKey, source: JsonSource): JsonNode | undefined {
  const properties = object.children ?? [];

  return properties.find((property) => {
    const [keyNode] = property.children ?? [];

    return source.textOf(keyNode) === key;
  });
}

function cellsOf(row: JsonNode | undefined, source: JsonSource): string[] | undefined {
  if (row?.type !== 'array') return undefined;
  const cellNodes = row.children ?? [];
  const cells = cellNodes.map((cellNode) => source.textOf(cellNode));

  return cells.every((cell) => cell !== undefined) ? cells : undefined;
}

function isScalar(node: JsonNode | undefined): node is ScalarNode {
  return node !== undefined && node.type !== 'object' && node.type !== 'array' && node.type !== 'property';
}

function wordsOf(scalar: ScalarNode, source: JsonSource): SpecWord[] {
  const text = source.textOf(scalar) ?? '';

  return toWords(text);
}

function toWords(text: string): SpecWord[] {
  return text ? [{ kind: 'text', text }] : [];
}

function toLabel(keyText: string): string {
  const first = keyText.charAt(0);

  return first.toUpperCase() + keyText.slice(1);
}
