import type {
  SpecListOrder,
  SpecNode,
  SpecReader,
  SpecWord,
} from '@computerwwwizards/spec-by-example-parser';
import MarkdownIt, { type StateInline, type Token } from 'markdown-it';
import {
  attachCaptions,
  type Block,
  nestUnderHeadings,
  splitSourceLines,
  toListItem,
  toTable,
} from './spec-blocks.ts';

interface TokenTree {
  token: Token;
  children: TokenTree[];
}

export function createMarkdownItReader(): SpecReader {
  let tokenize: ((specText: string) => Token[]) | undefined;

  return (specText) => {
    tokenize ??= createTokenizer();
    const tokens = tokenize(specText);
    const sourceLines = splitSourceLines(specText);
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
      return [toTable(lines, sourceLines)];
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

  const itemsWithLines = itemTrees.map((itemTree) => toItem(itemTree, sourceLines));
  const items = itemsWithLines.map(({ item }) => item);
  const lines = itemsWithLines.flatMap(({ labelLines }) => labelLines);

  return { kind: 'list', order, items, lines };
}

function toItem({ children }: TokenTree, sourceLines: string[]) {
  const blocks = children.flatMap((child) => toBlocks(child, sourceLines));

  return toListItem(blocks);
}
