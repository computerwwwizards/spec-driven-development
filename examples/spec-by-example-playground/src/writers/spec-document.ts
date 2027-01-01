import type { SpecListOrder, SpecNode, SpecWord } from '@computerwwwizards/spec-by-example-parser';

/**
 * The reader's nodes, with every line no node reads kept as `unread`, so a
 * writer can carry over what it cannot express instead of losing it. `lines`
 * are the node's own lines in the source, as the reader gave them.
 */
export type DocumentNode =
  | { kind: 'title'; words: SpecWord[]; lines: number[] }
  | { kind: 'section'; words: SpecWord[]; lines: number[]; children: DocumentNode[] }
  | { kind: 'paragraph'; words: SpecWord[]; lines: number[] }
  | { kind: 'list'; order: SpecListOrder; items: DocumentItem[]; lines: number[] }
  | { kind: 'table'; caption: string; header: string[]; rows: string[][]; lines: number[] }
  | { kind: 'unread'; lines: number[] };

export interface DocumentItem {
  words: SpecWord[];
  lines: number[];
  children: DocumentNode[];
}

export interface SpecDocument {
  nodes: DocumentNode[];
  /** The source lines of a part and all it holds, without indentation or the source format's comment marks. */
  sourceOf: (part: DocumentNode | DocumentItem) => string[];
}

export interface SpecWriter {
  write: (document: SpecDocument) => string;
  /** Takes the format's comment marks off a line, so a comment written in one format is carried as a comment into the next. */
  uncomment: (sourceLine: string) => string;
}

type Anchor = { kind: 'container'; children: DocumentNode[] } | { kind: 'sibling'; siblings: DocumentNode[]; node: DocumentNode };

export function toSpecDocument(specNodes: readonly SpecNode[], specText: string, uncomment: SpecWriter['uncomment']): SpecDocument {
  const sourceLines = specText.split(/\r\n?|\n/);
  const nodes = specNodes.map((node) => toDocumentNode(node, sourceLines));
  const unreadLines = new Set<number>();
  const readLines = new Set<number>();

  visitNodes(nodes, (part) => {
    const isUnread = 'kind' in part && part.kind === 'unread';
    for (const line of part.lines) (isUnread ? unreadLines : readLines).add(line);
  });

  const looseLines = sourceLines.flatMap((text, index) => {
    const line = index + 1;
    const isLoose = text.trim() !== '' && !readLines.has(line) && !unreadLines.has(line);

    return isLoose ? [line] : [];
  });
  placeLooseLines(nodes, looseLines);
  for (const line of looseLines) unreadLines.add(line);

  const sourceOf = (part: DocumentNode | DocumentItem) => {
    const lines = new Set<number>();
    visitNodes([part], ({ lines: own }) => {
      for (const line of own) lines.add(line);
    });
    const sorted = [...lines].sort((first, second) => first - second);
    const texts = sorted.map((line) => {
      const text = sourceLines[line - 1] ?? '';

      return unreadLines.has(line) ? uncomment(text) : text;
    });

    return dedent(texts);
  };

  return { nodes, sourceOf };
}

function toDocumentNode(node: SpecNode, sourceLines: readonly string[]): DocumentNode {
  const lines = [...node.lines];

  switch (node.kind) {
    case 'other':
      return { kind: 'unread', lines };
    case 'section': {
      const children = node.children.map((child) => toDocumentNode(child, sourceLines));

      return { ...node, lines, children };
    }
    case 'list':
      return toDocumentList(node, sourceLines);
    case 'table':
      return { ...node, lines, header: [...node.header], rows: node.rows.map((row) => [...row]) };
    default:
      return { ...node, lines, words: [...node.words] };
  }
}

/**
 * The reader gives a list the lines of all its items' labels together, with
 * lines of the format's own, like YAML's `steps:` or AsciiDoc's `+`. An item's
 * label starts at the first line that holds its text, and the item also takes
 * the lines before its last child. What no item takes stays with the list.
 */
function toDocumentList(list: Extract<SpecNode, { kind: 'list' }>, sourceLines: readonly string[]): DocumentNode {
  const pending = [...list.lines];
  const leftover: number[] = [];

  const items = list.items.map(({ words, children: specChildren }): DocumentItem => {
    const children = specChildren.map((child) => toDocumentNode(child, sourceLines));
    const labelText = words.map((word) => word.text).join('');
    const [firstLabelLine = ''] = labelText.split('\n');
    const labelKey = lettersOf(firstLabelLine).slice(0, 24);
    const labelStart = pending.findIndex((line) => lettersOf(sourceLines[line - 1] ?? '').includes(labelKey));
    const labelLineCount = labelText === '' ? 0 : labelText.split('\n').length;
    const skipped = labelText === '' ? 0 : Math.max(labelStart, 0);
    leftover.push(...pending.splice(0, skipped));
    const lines = pending.splice(0, labelLineCount);
    const lastChildLine = Math.max(0, ...children.flatMap(allLinesOf));
    while ((pending[0] ?? Infinity) < lastChildLine) lines.push(pending.shift() ?? 0);

    return { words: [...words], lines, children };
  });

  return { kind: 'list', order: list.order, items, lines: [...leftover, ...pending] };
}

/** A part the format cannot hold, kept as the lines it was written on. */
export function toUnread(part: DocumentNode | DocumentItem): DocumentNode {
  return { kind: 'unread', lines: allLinesOf(part) };
}

function lettersOf(text: string): string {
  return text.replace(/[^\p{L}\p{N}]/gu, '');
}

function allLinesOf(part: DocumentNode | DocumentItem): number[] {
  const lines: number[] = [];
  visitNodes([part], ({ lines: own }) => lines.push(...own));

  return lines;
}

function visitNodes(parts: readonly (DocumentNode | DocumentItem)[], visit: (part: DocumentNode | DocumentItem) => void) {
  for (const part of parts) {
    visit(part);
    if ('children' in part) visitNodes(part.children, visit);
    if ('items' in part) visitNodes(part.items, visit);
  }
}

/**
 * A line no node reads goes right after the last part that starts before it,
 * inside that part when it holds parts. Between two list items it so stays in
 * the first one, the only place every format keeps it without ending the list.
 */
function placeLooseLines(nodes: DocumentNode[], looseLines: readonly number[]) {
  const anchors: { line: number; anchor: Anchor }[] = [];
  const collect = (siblings: DocumentNode[]) => {
    for (const node of siblings) {
      const [firstLine] = node.lines;
      if (node.kind === 'list') {
        for (const item of node.items) {
          const itemLine = item.lines[0] ?? Math.min(...item.children.flatMap(allLinesOf));
          if (Number.isFinite(itemLine)) anchors.push({ line: itemLine, anchor: { kind: 'container', children: item.children } });
          collect(item.children);
        }
        continue;
      }
      // A section some formats open without a line of its own, like Gherkin's scenarios, still holds anchors.
      if (firstLine === undefined) {
        if (node.kind === 'section') collect(node.children);
        continue;
      }
      const anchor: Anchor = node.kind === 'section' ? { kind: 'container', children: node.children } : { kind: 'sibling', siblings, node };
      anchors.push({ line: firstLine, anchor });
      if (node.kind === 'section') collect(node.children);
    }
  };
  collect(nodes);

  const rootAnchor: Anchor = { kind: 'container', children: nodes };
  const linesByAnchor = new Map<Anchor, number[]>();
  for (const looseLine of looseLines) {
    const before = anchors.filter(({ line }) => line <= looseLine);
    const closest = before.reduce<(typeof anchors)[number] | undefined>((best, each) => (best && best.line > each.line ? best : each), undefined);
    const anchor = closest?.anchor ?? rootAnchor;
    const lines = linesByAnchor.get(anchor) ?? [];
    lines.push(looseLine);
    linesByAnchor.set(anchor, lines);
  }

  for (const [anchor, lines] of linesByAnchor) {
    if (anchor.kind === 'container') {
      anchor.children.unshift({ kind: 'unread', lines });
      continue;
    }
    if (anchor.node.kind === 'unread') {
      anchor.node.lines.push(...lines);
      continue;
    }
    const index = anchor.siblings.indexOf(anchor.node);
    anchor.siblings.splice(index + 1, 0, { kind: 'unread', lines });
  }
}

function dedent(texts: string[]): string[] {
  const nonBlank = texts.filter((text) => text.trim() !== '');
  const indents = nonBlank.map((text) => text.length - text.trimStart().length);
  const indent = Math.min(...indents);

  return nonBlank.map((text) => text.slice(indent).trimEnd());
}

/**
 * Joins a part's words, spelling each piece as the format needs. A piece the
 * format cannot spell makes the whole text unwritable. Whitespace runs become
 * one space, as the rules read them.
 */
export function spellWords(words: readonly SpecWord[], spell: (word: SpecWord, offset: number, text: string) => string | undefined): string | undefined {
  const text = words.map((word) => word.text).join('');
  const spelled: string[] = [];
  let offset = 0;

  for (const word of words) {
    const piece = spell(word, offset, text);
    if (piece === undefined) return undefined;
    spelled.push(piece);
    offset += word.text.length;
  }

  return spelled.join('').replace(/[ \t\r\n]+/g, ' ').trim();
}

export function visibleText(words: readonly SpecWord[]): string {
  const text = words.map((word) => word.text).join('');

  return text.replace(/[ \t\r\n]+/g, ' ').trim();
}

/** The parts the format keeps before any section, because a part written after a heading falls under it. */
export function beforeSections(nodes: readonly DocumentNode[]): DocumentNode[] {
  const firstSection = nodes.findIndex((node) => node.kind === 'section');
  if (firstSection === -1) return [...nodes];
  const head = nodes.slice(0, firstSection);
  const tail = nodes.slice(firstSection);
  const lifted = tail.filter((node) => node.kind !== 'section' && node.kind !== 'unread');
  const kept = tail.filter((node) => node.kind === 'section' || node.kind === 'unread');

  return [...head, ...lifted, ...kept];
}

export function parseCaption(caption: string): { label: string; name: string } | undefined {
  const separator = caption.indexOf(':');
  if (separator <= 0) return undefined;
  const label = caption.slice(0, separator);
  const name = caption.slice(separator + 1).trim();

  return { label, name };
}
