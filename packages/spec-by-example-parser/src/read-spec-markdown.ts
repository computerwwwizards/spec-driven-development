import MarkdownIt, { type StateInline, type Token } from 'markdown-it';
import type {
  SpecLines,
  SpecListItem,
  SpecListOrder,
  SpecNode,
  SpecReader,
  SpecWord,
} from './spec-reader.ts';

interface TokenTree {
  token: Token;
  children: TokenTree[];
}

type HeadingBlock = { kind: 'heading'; depth: number; words: SpecWord[]; lines: SpecLines };

type Block = HeadingBlock | SpecNode;

interface OpenHeading {
  depth: number;
  children: SpecNode[];
}

export function createSpecMarkdownReader(): SpecReader {
  let tokenize: ((specText: string) => Token[]) | undefined;

  return (specText) => {
    tokenize ??= createTokenizer();
    const tokens = tokenize(specText);
    const sourceLines = specText.split(/\r\n?|\n/);
    const trees = toTokenTrees(tokens);
    const blocks = trees.flatMap((tree) => toBlocks(tree, sourceLines));
    const captioned = attachCaptions(blocks);

    return nestUnderHeadings(captioned);
  };
}

function createTokenizer(): (specText: string) => Token[] {
  // The preset's nesting limit of 20 drops list levels past the ninth, and no
  // limit at all lets deeply nested lists overflow the stack.
  const markdown = new MarkdownIt('commonmark', { maxNesting: 100 }).enable('table');

  // Without it, emphasis eats the underscores of `{_id_}`.
  markdown.inline.ruler.push('variable', readVariable);
  // Joined text would hide which characters were escaped.
  markdown.core.ruler.disable('text_join');

  return (specText) => markdown.parse(specText, {});
}

function readVariable(state: StateInline, silent: boolean): boolean {
  const variablePattern = /\{[A-Za-z_][A-Za-z0-9_]*\}/y;
  variablePattern.lastIndex = state.pos;
  const variable = variablePattern.exec(state.src)?.[0];
  if (!variable) return false;

  if (!silent) {
    const token = state.push('variable', '', 0);
    token.content = variable;
  }
  state.pos += variable.length;

  return true;
}

function toTokenTrees(tokens: Token[]): TokenTree[] {
  const roots: TokenTree[] = [];
  const open: TokenTree[][] = [roots];

  for (const token of tokens) {
    if (token.nesting === -1) {
      open.pop();
      continue;
    }
    const tree: TokenTree = { token, children: [] };
    open.at(-1)?.push(tree);
    if (token.nesting === 1) open.push(tree.children);
  }

  return roots;
}

function toBlocks({ token, children }: TokenTree, sourceLines: string[]): Block[] {
  const lines = linesOf(token);
  const inline = children[0]?.token;

  switch (token.type) {
    case 'heading_open': {
      const levelDigit = token.tag.slice(1);
      const depth = Number(levelDigit);
      const words = toWords(inline);

      return [{ kind: 'heading', depth, words, lines }];
    }
    case 'paragraph_open': {
      const words = toWords(inline);

      return [{ kind: 'paragraph', words, lines }];
    }
    case 'bullet_list_open':
    case 'ordered_list_open':
      return [toList(token, children, sourceLines)];
    case 'table_open':
      return [toTable(token, sourceLines)];
    default:
      return [{ kind: 'other', lines }];
  }
}

function linesOf(token: Token): number[] {
  const [start, end] = token.map ?? [0, 0];

  return Array.from({ length: end - start }, (_, offset) => start + offset + 1);
}

function toWords(inline: Token | undefined): SpecWord[] {
  const pieces = inline?.children ?? [];

  return pieces.flatMap((piece): SpecWord[] => {
    if (piece.type === 'softbreak' || piece.type === 'hardbreak') {
      return [{ kind: 'text', text: '\n' }];
    }
    if (!piece.content) return [];
    const kind = piece.type === 'text_special' ? 'escaped' : 'text';

    return [{ kind, text: piece.content }];
  });
}

function listOrderOf(token: Token): SpecListOrder | undefined {
  if (token.type === 'ordered_list_open' && token.markup === '.') return 'ordered';
  if (token.type === 'bullet_list_open' && token.markup === '*') return 'unordered';

  return undefined;
}

function toList(token: Token, itemTrees: TokenTree[], sourceLines: string[]): SpecNode {
  const order = listOrderOf(token);
  if (!order) return { kind: 'other', lines: linesOf(token) };

  const itemsWithLines = itemTrees.map((itemTree) => toListItem(itemTree, sourceLines));
  const items = itemsWithLines.map(({ item }) => item);
  const lines = itemsWithLines.flatMap(({ labelLines }) => labelLines);

  return { kind: 'list', order, items, lines };
}

function toListItem(
  { children }: TokenTree,
  sourceLines: string[],
): { item: SpecListItem; labelLines: SpecLines } {
  const blocks = children.flatMap((child) => toBlocks(child, sourceLines));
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

function toTable(token: Token, sourceLines: string[]): SpecNode {
  const [start = 0, end = 0] = token.map ?? [];
  const headerLine = start + 1;
  const delimiterLine = start + 2;
  const header = splitCells(sourceLines[start] ?? '');
  const bodyRowCount = Math.max(end - start - 2, 0);
  const bodyLineNumbers = Array.from({ length: bodyRowCount }, (_, offset) => start + offset + 3);
  const bodyRows = bodyLineNumbers.map((line) => {
    const cells = splitCells(sourceLines[line - 1] ?? '');

    return { line, cells };
  });
  // A row whose cell count differs from the header stays out, so its line is
  // reported as unrecognized instead of padded or cut.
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

function attachCaptions(blocks: Block[]): Block[] {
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

function nestUnderHeadings(blocks: Block[]): SpecNode[] {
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
