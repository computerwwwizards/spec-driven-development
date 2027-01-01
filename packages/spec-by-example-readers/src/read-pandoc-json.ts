import type {
  SpecLines,
  SpecListOrder,
  SpecNode,
  SpecWord,
} from '@computerwwwizards/spec-by-example-parser';
import {
  attachCaptions,
  type Block,
  nestUnderHeadings,
  splitSourceLines,
  toListItem,
  toTable,
} from './spec-blocks.ts';

/**
 * Pandoc's JSON is external data, so it arrives as `unknown` and is narrowed
 * here, element by element, into the few shapes this reader uses.
 */
type PandocElement = { t: string; c: unknown };

type SourceRange = { startLine: number; startColumn: number; endLine: number; endColumn: number };

type Source = { lines: string[] };

/**
 * Maps the JSON that Pandoc writes for `commonmark+pipe_tables+sourcepos`
 * into the parser's nodes. Pandoc drops three things the rules need, so
 * they are read back from the source text: which bullet marked a list, the
 * cells as written (Pandoc pads short rows), and which characters were
 * escaped.
 */
export function readPandocJson(pandocJson: unknown, specText: string): SpecNode[] {
  const sourceLines = splitSourceLines(specText);
  const source: Source = { lines: sourceLines };
  const blocks = readDocumentBlocks(pandocJson);
  const mapped = blocks.flatMap((block) => toBlocks(block, source, []));
  const captioned = attachCaptions(mapped);

  return nestUnderHeadings(captioned);
}

function readDocumentBlocks(pandocJson: unknown): PandocElement[] {
  if (!isRecord(pandocJson)) throw new Error('Pandoc JSON is not an object');

  return toElements(pandocJson.blocks);
}

function toBlocks(element: PandocElement, source: Source, inheritedLines: SpecLines): Block[] {
  const { t: tag, c: content } = element;

  switch (tag) {
    case 'Div': {
      const [attr, children] = toTuple(content);
      const lines = linesOfAttr(attr);
      const innerLines = lines.length > 0 ? lines : inheritedLines;

      return toElements(children).flatMap((child) => toBlocks(child, source, innerLines));
    }
    case 'Header': {
      const [level, attr, inlines] = toTuple(content);
      const depth = typeof level === 'number' ? level : 0;
      const lines = linesOfAttr(attr);
      const words = toWords(toElements(inlines), source);

      return [{ kind: 'heading', depth, words, lines }];
    }
    case 'Para':
    case 'Plain': {
      const inlines = toElements(content);
      const words = toWords(inlines, source);
      const spanned = linesOfInlines(inlines);
      const lines = spanned.length > 0 ? spanned : inheritedLines;

      return [{ kind: 'paragraph', words, lines }];
    }
    case 'BulletList': {
      const order = bulletOrderOf(content, source, inheritedLines);
      const itemBlocks = toItemBlocks(content);

      return [toList({ order, itemBlocks, source, inheritedLines })];
    }
    case 'OrderedList': {
      const [listAttributes, items] = toTuple(content);
      const order = orderedOrderOf(listAttributes);
      const itemBlocks = toItemBlocks(items);

      return [toList({ order, itemBlocks, source, inheritedLines })];
    }
    case 'Table': {
      const [attr] = toTuple(content);
      const tableLines = linesOfAttr(attr);

      return [toTableOfLines(tableLines, source)];
    }
    default:
      return [{ kind: 'other', lines: linesOfElement(element, inheritedLines) }];
  }
}

function linesOfElement({ c: content }: PandocElement, inheritedLines: SpecLines): SpecLines {
  const [attr] = toTuple(content);
  const own = linesOfAttr(attr);

  return own.length > 0 ? own : inheritedLines;
}

/** Pandoc keeps no bullet character, so it is read where the first item starts. */
function bulletOrderOf(items: unknown, source: Source, inheritedLines: SpecLines): SpecListOrder | undefined {
  const [firstItem] = toItemBlocks(items);
  const firstBlock = firstItem?.[0];
  const firstRange = firstBlock ? rangesOfElement(firstBlock)[0] : undefined;
  const startLine = firstRange?.startLine ?? inheritedLines[0];
  const sourceLine = startLine === undefined ? '' : (source.lines[startLine - 1] ?? '');
  const contentColumn = firstRange?.startColumn ?? 1;
  const beforeContent = Array.from(sourceLine).slice(0, contentColumn - 1).join('');
  const marker = beforeContent.trimEnd().at(-1);

  return marker === '*' ? 'unordered' : undefined;
}

function orderedOrderOf(listAttributes: unknown): SpecListOrder | undefined {
  const [, , delimiter] = toTuple(listAttributes);
  const isPeriod = isElement(delimiter) && delimiter.t === 'Period';

  return isPeriod ? 'ordered' : undefined;
}

function toItemBlocks(items: unknown): PandocElement[][] {
  const itemList = Array.isArray(items) ? items : [];

  return itemList.map(toElements);
}

/** A list of another kind stays whole as `other`, as the markdown-it reader does. */
function toList({
  order,
  itemBlocks,
  source,
  inheritedLines,
}: {
  order: SpecListOrder | undefined;
  itemBlocks: PandocElement[][];
  source: Source;
  inheritedLines: SpecLines;
}): SpecNode {
  const itemsWithLines = itemBlocks.map((blocks) => toItem(blocks, source));

  if (!order) {
    const itemRanges = itemBlocks.flat().flatMap(rangesOfElement);
    const itemLines = linesOfRanges(itemRanges);
    const lines = itemLines.length > 0 ? itemLines : inheritedLines;

    return { kind: 'other', lines };
  }

  const items = itemsWithLines.map(({ item }) => item);
  const lines = itemsWithLines.flatMap(({ labelLines }) => labelLines);

  return { kind: 'list', order, items, lines };
}

function toItem(blocks: PandocElement[], source: Source) {
  const mapped = blocks.flatMap((block) => toBlocks(block, source, []));

  return toListItem(mapped);
}

/** Pandoc's range for a table can take in the blank lines after it, which are no rows. */
function toTableOfLines(pandocLines: SpecLines, source: Source): SpecNode {
  const lastWritten = pandocLines.findLastIndex((line) => (source.lines[line - 1] ?? '').trim() !== '');
  const tableLines = pandocLines.slice(0, lastWritten + 1);

  return toTable(tableLines, source.lines);
}

/**
 * With `sourcepos`, Pandoc wraps each inline in a Span that says where it was
 * written. A `Str` whose written text differs from its value was escaped
 * (`\{` or `&amp;`), which is what marks it as `escaped`.
 */
function toWords(inlines: PandocElement[], source: Source): SpecWord[] {
  return inlines.flatMap((inline) => toWordsOfInline(inline, source, undefined));
}

function toWordsOfInline(inline: PandocElement, source: Source, range: SourceRange | undefined): SpecWord[] {
  const { t: tag, c: content } = inline;

  switch (tag) {
    case 'Str': {
      const text = typeof content === 'string' ? content : '';
      const written = range ? sliceSource(source, range) : text;
      const kind = written === text ? 'text' : 'escaped';

      return [{ kind, text }];
    }
    case 'Space': {
      // Pandoc turns a run of spaces into one Space, but a literal keeps what was written.
      const written = range ? sliceSource(source, range) : '';
      const text = /^[ \t]+$/.test(written) ? written : ' ';

      return [{ kind: 'text', text }];
    }
    case 'SoftBreak':
    case 'LineBreak':
      return [{ kind: 'text', text: '\n' }];
    case 'Code':
    case 'RawInline': {
      const [, text] = toTuple(content);

      return typeof text === 'string' && text !== '' ? [{ kind: 'text', text }] : [];
    }
    case 'Span': {
      const [attr, children] = toTuple(content);
      const [ownRange] = rangesOfAttr(attr);

      return toElements(children).flatMap((child) => toWordsOfInline(child, source, ownRange ?? range));
    }
    case 'Emph':
    case 'Strong': {
      const variable = range ? variableWrittenAt(source, range) : undefined;
      if (variable) return [{ kind: 'text', text: variable }];

      return toElements(content).flatMap((child) => toWordsOfInline(child, source, undefined));
    }
    case 'Link':
    case 'Image': {
      const [, children] = toTuple(content);

      return toElements(children).flatMap((child) => toWordsOfInline(child, source, undefined));
    }
    default: {
      const children = Array.isArray(content) ? toElements(content) : [];

      return children.flatMap((child) => toWordsOfInline(child, source, undefined));
    }
  }
}

/**
 * Pandoc reads `{_id_}` as emphasis around `id`, but the underscores belong
 * to the variable's name, so the written text is kept when braces wrap it.
 */
function variableWrittenAt(source: Source, range: SourceRange): string | undefined {
  const sourceLine = Array.from(source.lines[range.startLine - 1] ?? '');
  const before = sourceLine[range.startColumn - 2];
  const after = sourceLine[range.endColumn - 1];
  const written = sliceSource(source, range);
  const braced = `${before ?? ''}${written}${after ?? ''}`;
  const isVariable = range.startLine === range.endLine && /^\{[A-Za-z_][A-Za-z0-9_]*\}$/.test(braced);

  return isVariable ? written : undefined;
}

function sliceSource(source: Source, range: SourceRange): string {
  if (range.startLine !== range.endLine) return '';
  const sourceLine = Array.from(source.lines[range.startLine - 1] ?? '');

  return sourceLine.slice(range.startColumn - 1, range.endColumn - 1).join('');
}

function linesOfInlines(inlines: PandocElement[]): SpecLines {
  const ranges = inlines.flatMap(rangesOfElement);

  return linesOfRanges(ranges);
}

function rangesOfElement({ t: tag, c: content }: PandocElement): SourceRange[] {
  const hasAttrFirst = tag === 'Span' || tag === 'Div' || tag === 'Code' || tag === 'CodeBlock' || tag === 'Table';
  if (hasAttrFirst) {
    const [attr] = toTuple(content);

    return rangesOfAttr(attr);
  }
  if (tag === 'Header') {
    const [, attr] = toTuple(content);

    return rangesOfAttr(attr);
  }

  return [];
}

function linesOfAttr(attr: unknown): SpecLines {
  const ranges = rangesOfAttr(attr);

  return linesOfRanges(ranges);
}

/** An end at column 1 means the range stops before that line. */
function linesOfRanges(ranges: SourceRange[]): number[] {
  if (ranges.length === 0) return [];
  const starts = ranges.map(({ startLine }) => startLine);
  const ends = ranges.map(({ endLine, endColumn, startLine }) =>
    Math.max(startLine, endColumn === 1 ? endLine - 1 : endLine),
  );
  const first = Math.min(...starts);
  const last = Math.max(...ends);

  return Array.from({ length: last - first + 1 }, (_, offset) => first + offset);
}

function rangesOfAttr(attr: unknown): SourceRange[] {
  const [, , keyValues] = toTuple(attr);
  const pairs = Array.isArray(keyValues) ? keyValues : [];
  const positions = pairs.flatMap((pair) => {
    const [key, value] = toTuple(pair);

    return key === 'data-pos' && typeof value === 'string' ? [value] : [];
  });
  const lastPosition = positions.at(-1) ?? '';
  const matches = lastPosition.matchAll(/(\d+):(\d+)-(\d+):(\d+)/g);

  return Array.from(matches, ([, startLine, startColumn, endLine, endColumn]) => ({
    startLine: Number(startLine),
    startColumn: Number(startColumn),
    endLine: Number(endLine),
    endColumn: Number(endColumn),
  }));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isElement(value: unknown): value is PandocElement {
  return isRecord(value) && typeof value.t === 'string';
}

function toElements(value: unknown): PandocElement[] {
  const list = Array.isArray(value) ? value : [];

  return list.filter(isElement).map(({ t, c }) => ({ t, c }));
}

function toTuple(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
