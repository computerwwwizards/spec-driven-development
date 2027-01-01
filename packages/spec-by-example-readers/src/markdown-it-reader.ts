import type { SpecListOrder, SpecReader } from '@computerwwwizards/spec-by-example-parser';
import MarkdownIt, { type StateInline, type Token } from 'markdown-it';
import { toCaptionedBlocks } from './markdown-it-blocks.ts';
import { nestUnderHeadings } from './spec-blocks.ts';

export function createMarkdownItReader(): SpecReader {
  let tokenize: ((specText: string) => Token[]) | undefined;

  return (specText) => {
    tokenize ??= createTokenizer();
    const tokens = tokenize(specText);
    const blocks = toCaptionedBlocks(tokens, specText, listOrderOf);

    return nestUnderHeadings(blocks);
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

function listOrderOf(token: Token): SpecListOrder | undefined {
  if (token.type === 'ordered_list_open' && token.markup === '.') return 'ordered';
  if (token.type === 'bullet_list_open' && token.markup === '*') return 'unordered';

  return undefined;
}
