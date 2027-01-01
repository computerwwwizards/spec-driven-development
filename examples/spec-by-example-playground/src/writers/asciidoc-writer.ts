import type { SpecWord } from '@computerwwwizards/spec-by-example-parser';
import { beforeSections, type DocumentItem, type DocumentNode, type SpecDocument, type SpecWriter, spellWords } from './spec-document.ts';

const enum Asciidoc {
  DeepestSection = 5,
  DeepestList = 5,
}

type List = Extract<DocumentNode, { kind: 'list' }>;

type Place = { level: number; sourceOf: SpecDocument['sourceOf'] };

export function createAsciidocWriter(): SpecWriter {
  return { write, uncomment };
}

function uncomment(sourceLine: string): string {
  return sourceLine.replace(/^(\s*)\/\/(?!\/)\s?/, '$1');
}

/** The title goes first: AsciiDoc reads a title only as the document's header. */
function write({ nodes, sourceOf }: SpecDocument): string {
  const title = nodes.find((node) => node.kind === 'title');
  const rest = nodes.filter((node) => node !== title);
  const place: Place = { level: 0, sourceOf };
  const titleBlocks = title ? writeNode(title, place) : [];
  const blocks = [...titleBlocks, ...writeBlocks(rest, place)];

  return blocks.length === 0 ? '' : `${blocks.join('\n\n')}\n`;
}

function writeBlocks(nodes: readonly DocumentNode[], place: Place): string[] {
  const ordered = beforeSections(nodes);
  const blocks: string[] = [];
  let previous: DocumentNode | undefined;

  for (const node of ordered) {
    // A list right after a list would continue it or nest in it.
    const followsList = node.kind === 'list' && previous?.kind === 'list';
    const written = followsList ? writeComments(place.sourceOf(node)) : writeNode(node, place);
    blocks.push(...written.map((lines) => lines.join('\n')));
    if (node.kind !== 'unread') previous = node;
  }

  return blocks;
}

function writeNode(node: DocumentNode, place: Place): string[][] {
  const unwritable = () => writeComments(place.sourceOf(node));

  switch (node.kind) {
    case 'title': {
      const text = spellAsciidoc(node.words);

      return text === undefined ? unwritable() : [[`= ${text}`]];
    }
    case 'section': {
      const level = place.level + 1;
      const text = spellAsciidoc(node.words);
      if (text === undefined || level > Asciidoc.DeepestSection) return unwritable();
      const heading = `${'='.repeat(level + 1)} ${text}`;
      const children = writeBlocks(node.children, { ...place, level });

      return [[[heading, ...children].join('\n\n')]];
    }
    case 'paragraph': {
      const text = spellAsciidoc(node.words);

      return text === undefined || !isParagraphLine(text) ? unwritable() : [[text]];
    }
    case 'list': {
      const lines = writeList(node, 1, place);

      return lines ? [lines] : unwritable();
    }
    case 'table': {
      const lines = writeTable(node);

      return lines ? [lines] : unwritable();
    }
    case 'unread':
      return writeComments(place.sourceOf(node));
  }
}

function writeList(list: List, depth: number, place: Place): string[] | undefined {
  if (depth > Asciidoc.DeepestList) return undefined;
  const marker = (list.order === 'ordered' ? '.' : '*').repeat(depth);

  return list.items.flatMap((item) => writeItem(item, marker, depth, place));
}

/**
 * A block joins an item after a `+` line, and a nested list after the item's
 * other blocks, or the `+` would join the nested list's last item instead.
 */
function writeItem(item: DocumentItem, marker: string, depth: number, place: Place): string[] {
  const label = spellAsciidoc(item.words);
  if (!label) return writeComments(place.sourceOf(item)).flat();

  const blocks = item.children.filter((child) => child.kind !== 'list');
  const [nestedList, ...otherLists] = item.children.filter((child) => child.kind === 'list');
  const blockLines = blocks.flatMap((child) => writeItemBlock(child, place));
  const otherListLines = otherLists.flatMap((child) => writeComments(place.sourceOf(child)).flat());
  const nestedLines = nestedList ? (writeList(nestedList, depth + 1, place) ?? writeComments(place.sourceOf(nestedList)).flat()) : [];

  return [`${marker} ${label}`, ...blockLines, ...otherListLines, ...nestedLines];
}

function writeItemBlock(child: DocumentNode, place: Place): string[] {
  const comments = () => writeComments(place.sourceOf(child)).flat();

  switch (child.kind) {
    case 'table': {
      const lines = writeTable(child);

      return lines ? ['+', ...lines] : comments();
    }
    case 'paragraph': {
      const text = spellAsciidoc(child.words);

      return text !== undefined && isParagraphLine(text) ? ['+', text] : comments();
    }
    default:
      return comments();
  }
}

function writeTable({ caption, header, rows }: Extract<DocumentNode, { kind: 'table' }>): string[] | undefined {
  const cells = [header, ...rows].flat();
  const hasPipe = cells.some((cell) => cell.includes('|'));
  const hasWritableCaption = caption === '' || /^[^\s.]/.test(caption);
  if (header.length === 0 || hasPipe || !hasWritableCaption) return undefined;

  const toRow = (row: readonly string[]) => `| ${row.join(' | ')}`;
  const captionLines = caption === '' ? [] : [`.${caption}`];
  const rowLines = rows.map(toRow);

  return [...captionLines, '|===', toRow(header), '', ...rowLines, '|==='];
}

function writeComments(texts: string[]): string[][] {
  if (texts.length === 0) return [];
  const comments = texts.map((text) => `// ${text}`);

  return [comments];
}

/**
 * AsciiDoc reads the words as written, so only `\{name}` needs care: it is
 * the one escape the reader knows. A text that holds `\{name}` as plain
 * characters, or an escaped `"`, cannot be written.
 */
function spellAsciidoc(words: readonly SpecWord[]): string | undefined {
  const reference = /^\{[A-Za-z_][A-Za-z0-9_]*\}/;
  const escapedReference = /\\\{[A-Za-z_][A-Za-z0-9_]*\}/;

  return spellWords(words, (word, offset, text) => {
    if (word.kind === 'text') return escapedReference.test(word.text) ? undefined : word.text;
    const rest = text.slice(offset);
    if (reference.test(rest)) return `\\${word.text}`;

    return /[{"]/.test(word.text) ? undefined : word.text;
  });
}

/**
 * A line AsciiDoc would read as a list, a heading, a block title, a comment, a table, an attribute,
 * an admonition, a block macro or a block delimiter is no paragraph. Only one `-` starts a list, so `-- more` is a paragraph.
 */
function isParagraphLine(text: string): boolean {
  const startsBlock = /^((-|[.*]+)\s|\d+\.\s|\.\S|=+\s|\|===|\/\/|:[\w-]+:|\[.*\]$|\+$|>\s|\w+::\S*\[.*\]$|(NOTE|TIP|IMPORTANT|WARNING|CAUTION):\s|<<<|'''|--$|={4}|`{3}|-{4}|\.{4}|_{4}|\*{3}$|\*{4}|\+{4})/.test(text);
  const isTerm = /\S(::|;;)(\s|$)/.test(text);

  return text !== '' && !startsBlock && !isTerm;
}
