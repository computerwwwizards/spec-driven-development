import type { SpecListOrder, SpecNode, SpecWord } from '@computerwwwizards/spec-by-example-parser';
import type { Token } from 'markdown-it';
import {
  attachCaptions,
  type Block,
  splitSourceLines,
  toListItem,
  toTable,
} from './spec-blocks.ts';

/** Each format gives its own meaning to a list marker, so the reader decides it. */
export type ListOrderOf = (token: Token) => SpecListOrder | undefined;

interface TokenTree {
  token: Token;
  children: TokenTree[];
}

interface BlockContext {
  sourceLines: string[];
  listOrderOf: ListOrderOf;
}

export function toCaptionedBlocks(tokens: Token[], specText: string, listOrderOf: ListOrderOf): Block[] {
  const sourceLines = splitSourceLines(specText);
  const context: BlockContext = { sourceLines, listOrderOf };
  const trees = toTokenTrees(tokens);
  const blocks = trees.flatMap((tree) => toBlocks(tree, context));

  return attachCaptions(blocks);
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

function toBlocks({ token, children }: TokenTree, context: BlockContext): Block[] {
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
      return [toList(token, children, context)];
    case 'table_open':
      return [toTable(lines, context.sourceLines)];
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

function toList(token: Token, itemTrees: TokenTree[], context: BlockContext): SpecNode {
  const order = context.listOrderOf(token);
  if (!order) return { kind: 'other', lines: linesOf(token) };

  const itemsWithLines = itemTrees.map((itemTree) => toItem(itemTree, context));
  const items = itemsWithLines.map(({ item }) => item);
  const lines = itemsWithLines.flatMap(({ labelLines }) => labelLines);

  return { kind: 'list', order, items, lines };
}

function toItem({ children }: TokenTree, context: BlockContext) {
  const blocks = children.flatMap((child) => toBlocks(child, context));

  return toListItem(blocks);
}
