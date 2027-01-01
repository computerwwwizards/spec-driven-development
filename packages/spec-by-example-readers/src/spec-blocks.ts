import type {
  SpecLines,
  SpecListItem,
  SpecNode,
  SpecWord,
} from '@computerwwwizards/spec-by-example-parser';

/**
 * A heading before it is nested. Both libraries give headings as a flat
 * sequence, and the rules read sections, so every reader nests them here.
 */
export type HeadingBlock = { kind: 'heading'; depth: number; words: SpecWord[]; lines: SpecLines };

export type Block = HeadingBlock | SpecNode;

interface OpenHeading {
  depth: number;
  children: SpecNode[];
}

export function splitSourceLines(specText: string): string[] {
  return specText.split(/\r\n?|\n/);
}

/**
 * The first paragraph of an item is its label. A table inside an item takes
 * its caption as it does at the top, and a heading there opens no section.
 */
export function toListItem(blocks: Block[]): { item: SpecListItem; labelLines: SpecLines } {
  const captioned = attachCaptions(blocks);
  const nodes = captioned.map(withoutHeading);
  const [label, ...rest] = nodes;

  if (label?.kind !== 'paragraph') {
    return { item: { words: [], children: nodes }, labelLines: [] };
  }

  return { item: { words: label.words, children: rest }, labelLines: label.lines };
}

function withoutHeading(block: Block): SpecNode {
  return block.kind === 'heading' ? { kind: 'other', lines: block.lines } : block;
}

/**
 * Both libraries pad a short row with empty cells, which would hide the
 * mistake, so the cells are read from the source lines. A row whose cell
 * count differs from the header stays out, so its line is reported as
 * unrecognized instead of padded or cut.
 */
export function toTable(tableLines: SpecLines, sourceLines: readonly string[]): SpecNode {
  const [headerLine, delimiterLine, ...bodyLines] = tableLines;
  if (headerLine === undefined || delimiterLine === undefined) return { kind: 'other', lines: tableLines };

  const headerText = sourceLines[headerLine - 1] ?? '';
  const header = splitCells(headerText);
  const bodyRows = bodyLines.map((line) => {
    const rowText = sourceLines[line - 1] ?? '';
    const cells = splitCells(rowText);

    return { line, cells };
  });
  const fullRows = bodyRows.filter(({ cells }) => cells.length === header.length);
  const rows = fullRows.map(({ cells }) => cells);
  const rowLines = fullRows.map(({ line }) => line);
  const lines = [headerLine, delimiterLine, ...rowLines];

  return { kind: 'table', caption: '', header, rows, lines };
}

function splitCells(sourceLine: string): string[] {
  const withoutOuterPipes = sourceLine.trim().replace(/^\||(?<!\\)\|$/g, '');
  const cells = withoutOuterPipes.split(/(?<!\\)\|/);

  return cells.map((cell) => cell.trim().replaceAll('\\|', '|'));
}

export function attachCaptions(blocks: Block[]): Block[] {
  const attached: Block[] = [];

  for (const block of blocks) {
    const previous = attached.at(-1);
    const caption = block.kind === 'paragraph' ? captionOf(block.words) : undefined;

    if (previous?.kind === 'table' && previous.caption === '' && caption !== undefined) {
      const lines = [...previous.lines, ...block.lines];
      attached[attached.length - 1] = { ...previous, caption, lines };
      continue;
    }
    attached.push(block);
  }

  return attached;
}

function captionOf(words: SpecWord[]): string | undefined {
  const text = words.map((word) => word.text).join('');
  if (!text.startsWith(':')) return undefined;

  return text.slice(1).trim();
}

export function nestUnderHeadings(blocks: Block[]): SpecNode[] {
  const root: SpecNode[] = [];
  const open: OpenHeading[] = [];

  for (const block of blocks) {
    if (block.kind !== 'heading') {
      const container = open.at(-1)?.children ?? root;
      container.push(block);
      continue;
    }

    while (open.length > 0 && (open.at(-1)?.depth ?? 0) >= block.depth) open.pop();
    const parent = open.at(-1);
    const container = parent?.children ?? root;
    const { words, lines } = block;

    // `#` names the file, so it opens no section and what follows stays at the top.
    if (block.depth === 1) {
      container.push({ kind: 'title', words, lines });
      continue;
    }

    const parentDepth = parent?.depth ?? 1;
    const children: SpecNode[] = [];
    // A heading that skips a level opens no section, so what it holds is unrecognized.
    const node: SpecNode =
      block.depth === parentDepth + 1
        ? { kind: 'section', words, lines, children }
        : { kind: 'other', lines };
    container.push(node);
    open.push({ depth: block.depth, children });
  }

  return root;
}
