import asciidoctor, {
  type AbstractBlock,
  type Asciidoctor,
  type Block,
  type Document,
  type List,
  type ListItem,
  type Section,
  type Table,
} from '@asciidoctor/core';
import type {
  SpecLines,
  SpecListItem,
  SpecListOrder,
  SpecNode,
  SpecReader,
  SpecWord,
} from '@computerwwwizards/spec-by-example-parser';
import { splitSourceLines } from './spec-blocks.ts';

export function createAsciidocReader(): SpecReader {
  let processor: Asciidoctor | undefined;

  return (specText) => {
    processor ??= asciidoctor();
    const document = processor.load(specText, { sourcemap: true });
    const sourceLines = splitSourceLines(specText);
    const titleNodes = toTitle(document, sourceLines);
    const topBlocks = document.getBlocks();
    const bodyNodes = topBlocks.flatMap((block) => toNodes(block, 0, sourceLines));

    return [...titleNodes, ...bodyNodes];
  };
}

function toTitle(document: Document, sourceLines: readonly string[]): SpecNode[] {
  if (!document.hasHeader()) return [];
  const titleIndex = sourceLines.findIndex((line) => /^=\s+\S/.test(line));
  const titleLine = titleIndex + 1;
  const words = headingWords(titleLine, sourceLines);

  return [{ kind: 'title', words, lines: [titleLine] }];
}

/**
 * Words come from the source lines, not from Asciidoctor's converted text,
 * because conversion resolves `{name}` as an attribute, curls apostrophes and
 * forgets which characters were escaped.
 */
function toNodes(block: AbstractBlock, parentLevel: number, sourceLines: readonly string[]): SpecNode[] {
  const line = block.getLineNumber();
  const lines = line === undefined ? [] : [line];

  switch (block.getContext()) {
    case 'preamble': {
      const preambleBlocks = block.getBlocks();

      return preambleBlocks.flatMap((child) => toNodes(child, parentLevel, sourceLines));
    }
    case 'section':
      return [toSection(block as Section, parentLevel, sourceLines)];
    case 'paragraph':
      return [toParagraph(block as Block, sourceLines)];
    case 'olist':
    case 'ulist':
      return [toList(block as List, sourceLines)];
    case 'table':
      return [toTable(block as Table, sourceLines)];
    default:
      return [{ kind: 'other', lines }];
  }
}

function toSection(section: Section, parentLevel: number, sourceLines: readonly string[]): SpecNode {
  const line = section.getLineNumber();
  const level = section.getLevel();
  // A section that skips a level opens no section, so what it holds is unrecognized.
  if (level !== parentLevel + 1) return { kind: 'other', lines: [line] };

  const words = headingWords(line, sourceLines);
  const sectionBlocks = section.getBlocks();
  const children = sectionBlocks.flatMap((child) => toNodes(child, level, sourceLines));

  return { kind: 'section', words, lines: [line], children };
}

function headingWords(line: number, sourceLines: readonly string[]): SpecWord[] {
  const headingText = sourceLines[line - 1] ?? '';
  const name = headingText.replace(/^[=#]+\s+/, '');

  return toWords(name);
}

function toParagraph(paragraph: Block, sourceLines: readonly string[]): SpecNode {
  const firstLine = paragraph.getLineNumber() ?? 0;
  const paragraphLines = paragraph.getSourceLines();
  const lineCount = paragraphLines.length;
  const lines = lineRange(firstLine, lineCount);
  const paragraphText = textOfLines(lines, sourceLines);
  const words = toWords(paragraphText);

  return { kind: 'paragraph', words, lines };
}

function listOrderOf(marker: string): SpecListOrder | undefined {
  if (/^\.+$/.test(marker)) return 'ordered';
  if (/^\*+$/.test(marker)) return 'unordered';

  return undefined;
}

function toList(list: List, sourceLines: readonly string[]): SpecNode {
  const listItems = list.getItems();
  const firstMarker = listItems[0]?.getMarker() ?? '';
  const order = listOrderOf(firstMarker);
  if (!order) return { kind: 'other', lines: [list.getLineNumber()] };

  const itemsWithLines = listItems.map((listItem) => toItem(listItem, sourceLines));
  const items = itemsWithLines.map(({ item }) => item);
  const lines = itemsWithLines.flatMap(({ itemLines }) => itemLines);

  return { kind: 'list', order, items, lines };
}

function toItem(listItem: ListItem, sourceLines: readonly string[]): { item: SpecListItem; itemLines: SpecLines } {
  const firstLine = listItem.getLineNumber();
  // The converted text keeps one line per source line, so it counts the label's lines.
  const convertedText = listItem.getText();
  const lineCount = convertedText.split('\n').length;
  const labelLines = lineRange(firstLine, lineCount);
  const labelText = textOfLines(labelLines, sourceLines);
  const withoutMarker = labelText.replace(/^\s*\S+\s+/, '');
  const words = toWords(withoutMarker);

  const childBlocks: AbstractBlock[] = listItem.getBlocks();
  const children = childBlocks.flatMap((child) => toNodes(child, 0, sourceLines));
  const continuationLines = childBlocks.flatMap((child) => continuationLineOf(child, sourceLines));
  const itemLines = [...labelLines, ...continuationLines];

  return { item: { words, children }, itemLines };
}

/** A `+` line attaches the block after it to the item, so it belongs to the item. */
function continuationLineOf(block: AbstractBlock, sourceLines: readonly string[]): number[] {
  const startLine = blockStartLine(block, sourceLines);
  const previousLine = startLine - 1;
  const previousText = sourceLines[previousLine - 1] ?? '';

  return previousText.trim() === '+' ? [previousLine] : [];
}

/** Asciidoctor gives the line of a block's delimiter, after its title and attribute lines. */
function blockStartLine(block: AbstractBlock, sourceLines: readonly string[]): number {
  let startLine = block.getLineNumber() ?? 0;
  while (isTitleOrAttributeLine(sourceLines[startLine - 2] ?? '')) startLine--;

  return startLine;
}

function isTitleOrAttributeLine(sourceLine: string): boolean {
  return /^\.[^\s.]/.test(sourceLine) || /^\[.*\]$/.test(sourceLine);
}

function toTable(table: Table, sourceLines: readonly string[]): SpecNode {
  const delimiterLine = table.getLineNumber();
  const startLine = blockStartLine(table, sourceLines);
  const headLines = lineRange(startLine, delimiterLine - startLine + 1);
  const [headRow] = table.getHeadRows();
  if (!headRow) return { kind: 'other', lines: headLines };

  const header = headRow.map((cell) => cell.getSource());
  const bodyRows = table.getBodyRows();
  const fullRows = fullRowsOf(headRow, bodyRows, sourceLines);
  const rows = fullRows.map((row) => row.map((cell) => cell.getSource()));
  const cellLines = [headRow, ...fullRows].flat().map((cell) => cell.getLineNumber() ?? 0);
  const uniqueCellLines = new Set(cellLines);
  const delimiterText = sourceLines[delimiterLine - 1];
  const closingIndex = sourceLines.indexOf(delimiterText ?? '', delimiterLine);
  const closingLines = closingIndex === -1 ? [] : [closingIndex + 1];
  const titleLine = headLines.find((line) => /^\.[^\s.]/.test(sourceLines[line - 1] ?? ''));
  const titleText = titleLine === undefined ? '' : (sourceLines[titleLine - 1] ?? '');
  const caption = titleText.slice(1).trim();
  const lines = [...headLines, ...uniqueCellLines, ...closingLines];

  return { kind: 'table', caption, header, rows, lines };
}

/**
 * Asciidoctor moves the cells past the header's width into the next row and
 * drops an incomplete last row, so a line can keep fewer cells than it writes.
 * Such a line stays out with every row that has a cell on it, and so does each
 * line of those rows, so all of them are reported, as the Markdown reader
 * reports a row whose cell count differs from the header.
 */
function fullRowsOf(
  headRow: readonly Table.Cell[],
  bodyRows: readonly Table.Cell[][],
  sourceLines: readonly string[],
): readonly Table.Cell[][] {
  const lineOf = (cell: Table.Cell) => cell.getLineNumber() ?? 0;
  const losingLines = linesLosingCells([headRow, ...bodyRows], sourceLines);
  const touchesLosingLine = (row: readonly Table.Cell[]) => row.some((cell) => losingLines.has(lineOf(cell)));
  let rowsLeft = bodyRows;

  for (;;) {
    const droppedRows = rowsLeft.filter(touchesLosingLine);
    if (droppedRows.length === 0) return rowsLeft;
    const droppedCells = droppedRows.flat();
    for (const cell of droppedCells) losingLines.add(lineOf(cell));
    rowsLeft = rowsLeft.filter((row) => !touchesLosingLine(row));
  }
}

function linesLosingCells(tableRows: readonly (readonly Table.Cell[])[], sourceLines: readonly string[]): Set<number> {
  const keptCells = new Map<number, number>();

  for (const cell of tableRows.flat()) {
    const line = cell.getLineNumber() ?? 0;
    const keptBefore = keptCells.get(line) ?? 0;
    keptCells.set(line, keptBefore + 1);
  }
  const losing = [...keptCells].filter(([line, kept]) => {
    const sourceLine = sourceLines[line - 1] ?? '';
    const cellMarks = sourceLine.match(/(?<!\\)\|/g) ?? [];

    return cellMarks.length > kept;
  });
  const losingLines = losing.map(([line]) => line);

  return new Set(losingLines);
}

function lineRange(firstLine: number, count: number): number[] {
  return Array.from({ length: count }, (_, offset) => firstLine + offset);
}

function textOfLines(lines: readonly number[], sourceLines: readonly string[]): string {
  const texts = lines.map((line) => sourceLines[line - 1] ?? '');

  return texts.join('\n');
}

/** `\{name}` is AsciiDoc's escape for an attribute reference, so it reads as written. */
function toWords(text: string): SpecWord[] {
  const escapedReference = /\\(\{[A-Za-z_][A-Za-z0-9_]*\})/g;
  const words: SpecWord[] = [];
  let textStart = 0;

  for (const match of text.matchAll(escapedReference)) {
    const before = text.slice(textStart, match.index);
    const [whole, reference = ''] = match;

    if (before) words.push({ kind: 'text', text: before });
    words.push({ kind: 'escaped', text: reference });
    textStart = match.index + whole.length;
  }

  const rest = text.slice(textStart);
  if (rest) words.push({ kind: 'text', text: rest });

  return words;
}
