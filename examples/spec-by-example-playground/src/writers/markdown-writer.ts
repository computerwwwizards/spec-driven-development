import type { SpecListOrder, SpecWord } from '@computerwwwizards/spec-by-example-parser';
import { beforeSections, type DocumentNode, type SpecDocument, type SpecWriter, spellWords } from './spec-document.ts';

const enum Markdown {
  DeepestHeading = 6,
}

type ItemBlock = { block: string; isList: boolean };

/** What a format built on Markdown, like Gauge, spells its own way. */
export type MarkdownDialect = {
  spell: (words: readonly SpecWord[]) => string;
  markerOf: (order: SpecListOrder, index: number) => string;
  comment: (text: string) => string;
};

type Place = { depth: number; inItem: boolean; sourceOf: SpecDocument['sourceOf']; dialect: MarkdownDialect };

export function createMarkdownWriter(): SpecWriter {
  const dialect: MarkdownDialect = { spell: spellMarkdownWords, markerOf: markdownMarkerOf, comment: htmlComment };
  const write = (document: SpecDocument) => writeMarkdown(document, dialect);

  return { write, uncomment };
}

export function writeMarkdown({ nodes, sourceOf }: SpecDocument, dialect: MarkdownDialect): string {
  const place: Place = { depth: 1, inItem: false, sourceOf, dialect };
  const blocks = writeBlocks(nodes, place);

  return blocks.length === 0 ? '' : `${blocks.join('\n\n')}\n`;
}

function uncomment(sourceLine: string): string {
  const opening = '<!--';
  const closing = '-->';
  const content = sourceLine.trimStart();
  const indent = sourceLine.slice(0, sourceLine.length - content.length);
  const comment = content.trimEnd();
  const isComment = comment.length >= opening.length + closing.length && comment.startsWith(opening) && comment.endsWith(closing);
  if (!isComment) return sourceLine;
  const inner = comment.slice(opening.length, comment.length - closing.length);
  const withoutLeadingSpace = inner.replace(/^\s/, '');
  const text = withoutLeadingSpace.replace(/\s$/, '');

  return `${indent}${text}`;
}

function writeBlocks(nodes: readonly DocumentNode[], place: Place): string[] {
  const ordered = beforeSections(nodes);

  return ordered.flatMap((node) => writeNode(node, place));
}

function writeNode(node: DocumentNode, place: Place): string[] {
  const unwritable = () => writeUnread(place.sourceOf(node), place.dialect);

  switch (node.kind) {
    case 'title': {
      const text = spellHeading(node.words, place.dialect);

      return [`# ${text}`];
    }
    case 'section': {
      const level = place.depth + 1;
      if (place.inItem || level > Markdown.DeepestHeading) return unwritable();
      const text = spellHeading(node.words, place.dialect);
      const heading = `${'#'.repeat(level)} ${text}`;
      const childPlace = { ...place, depth: level };
      const children = writeBlocks(node.children, childPlace);

      return [[heading, ...children].join('\n\n')];
    }
    case 'paragraph':
      return [spellMarkdown(node.words, place.dialect)];
    case 'list':
      return writeList(node, place);
    case 'table':
      return node.header.length === 0 ? unwritable() : [writeTable(node)];
    case 'unread':
      return writeUnread(place.sourceOf(node), place.dialect);
  }
}

/**
 * An item with no text is no step, so it is carried as a comment. A comment
 * at the margin would end the list, so it goes inside the item before it.
 */
function writeList(list: Extract<DocumentNode, { kind: 'list' }>, place: Place): string[] {
  const before: string[] = [];
  const items: { marker: string; label: string; children: ItemBlock[] }[] = [];
  const childPlace = { ...place, inItem: true };

  for (const item of list.items) {
    const label = spellMarkdown(item.words, place.dialect);
    const previous = items.at(-1);
    if (label === '') {
      const comments = writeUnread(place.sourceOf(item), place.dialect);
      const commentBlocks = comments.map((block) => ({ block, isList: false }));
      if (previous) previous.children.push(...commentBlocks);
      else before.push(...comments);
      continue;
    }
    const marker = place.dialect.markerOf(list.order, items.length);
    const children = item.children.flatMap((child) => {
      const blocks = writeNode(child, childPlace);
      const isList = child.kind === 'list';

      return blocks.map((block) => ({ block, isList }));
    });
    items.push({ marker, label, children });
  }

  const hasLooseItems = items.some(({ children }) => children.some(({ isList }) => !isList));
  const written = items.map(({ marker, label, children }) => {
    const indent = ' '.repeat(marker.length + 1);
    const parts = children.map(({ block, isList }) => {
      const indented = indentBlock(block, indent);

      return isList ? `\n${indented}` : `\n\n${indented}`;
    });

    return [`${marker} ${label}`, ...parts].join('');
  });
  const listText = written.join(hasLooseItems ? '\n\n' : '\n');

  return written.length === 0 ? before : [...before, listText];
}

function indentBlock(block: string, indent: string): string {
  const lines = block.split('\n');
  const indented = lines.map((line) => (line === '' ? line : `${indent}${line}`));

  return indented.join('\n');
}

function writeTable({ caption, header, rows }: Extract<DocumentNode, { kind: 'table' }>): string {
  const escapedHeader = header.map(escapeCell);
  const escapedRows = rows.map((row) => row.map(escapeCell));
  const widths = escapedHeader.map((cell, column) => {
    const lengths = escapedRows.map((row) => row[column]?.length ?? 0);

    return Math.max(1, cell.length, ...lengths);
  });
  const toLine = (cells: string[]) => {
    const padded = cells.map((cell, column) => cell.padEnd(widths[column] ?? 1));

    return `| ${padded.join(' | ')} |`;
  };
  const dashes = widths.map((width) => '-'.repeat(width));
  const lines = [toLine(escapedHeader), toLine(dashes), ...escapedRows.map(toLine)];
  const table = lines.join('\n');
  if (caption === '') return table;
  const captionText = escapeMarkdown(caption);

  return `${table}\n\n: ${captionText}`;
}

function escapeCell(cell: string): string {
  return cell.replaceAll('|', '\\|');
}

function writeUnread(texts: string[], dialect: MarkdownDialect): string[] {
  if (texts.length === 0) return [];
  const comments = texts.map(dialect.comment);

  return [comments.join('\n')];
}

function htmlComment(text: string): string {
  return `<!-- ${text} -->`;
}

function markdownMarkerOf(order: SpecListOrder, index: number): string {
  return order === 'ordered' ? `${index + 1}.` : '*';
}

/**
 * A piece written as escaped stays escaped. Markdown reads `*`, `_`, brackets
 * and the like as formatting, which would hide them from the text, so they
 * are escaped too. `{`, `}` and `"` are left as they are: they mark variables
 * and literals.
 */
function spellMarkdownWords(words: readonly SpecWord[]): string {
  return spellWords(words, (word) => (word.kind === 'escaped' ? escapePunctuation(word.text) : escapeMarkdown(word.text))) ?? '';
}

function spellMarkdown(words: readonly SpecWord[], dialect: MarkdownDialect): string {
  const spelled = dialect.spell(words);

  return escapeLineStart(spelled);
}

/** Markdown reads `#`s after a space at the end of a heading as its closing marks, not as text. */
function spellHeading(words: readonly SpecWord[], dialect: MarkdownDialect): string {
  const spelled = spellMarkdown(words, dialect);

  return /(^|\s)#+$/.test(spelled) ? spelled.replace(/#$/, '\\#') : spelled;
}

/** An `_` between letters never marks emphasis, so it is left as it is. */
export function escapeMarkdown(text: string): string {
  const escaped = text.replace(/[\\`*[\]<>&|~]/g, '\\$&');

  return escaped.replace(/(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, '\\_');
}

export function escapePunctuation(text: string): string {
  return text.replace(/[!-/:-@[-`{-~]/g, '\\$&');
}

/** What would start a heading, a quote, a list or a rule at the start of a line. */
function escapeLineStart(text: string): string {
  if (/^\d+[.)]/.test(text)) return text.replace(/^(\d+)([.)])/, '$1\\$2');

  return /^[#>+=-]/.test(text) ? `\\${text}` : text;
}
