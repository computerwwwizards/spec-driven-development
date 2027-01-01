import type {
  SpecListOrder,
  SpecNode,
  SpecReader,
  SpecWord,
} from '@computerwwwizards/spec-by-example-parser';
import MarkdownIt, { type StateInline, type Token } from 'markdown-it';
import { toCaptionedBlocks } from './markdown-it-blocks.ts';
import { type Block, nestUnderHeadings } from './spec-blocks.ts';

const enum GaugeLabel {
  Scenarios = 'Scenarios',
  Tags = 'Tags:',
}

/**
 * Gauge writes scenarios as `##` headings with no section around them, while
 * the default rules read scenarios under a `Scenarios` section. The reader
 * gives them that section, so the same rules read Gauge and Markdown.
 */
export function createGaugeReader(): SpecReader {
  let tokenize: ((specText: string) => Token[]) | undefined;

  return (specText) => {
    tokenize ??= createTokenizer();
    const tokens = tokenize(specText);
    const blocks = toCaptionedBlocks(tokens, specText, listOrderOf);
    const withoutTags = blocks.map(tagsAsOther);
    const nodes = nestUnderHeadings(withoutTags);

    return gatherScenarios(nodes);
  };
}

function createTokenizer(): (specText: string) => Token[] {
  // The preset's nesting limit of 20 drops list levels past the ninth, and no
  // limit at all lets deeply nested lists overflow the stack.
  const markdown = new MarkdownIt('commonmark', { html: false, maxNesting: 100 }).enable('table');

  markdown.inline.ruler.before('autolink', 'parameter', readParameter);
  markdown.inline.ruler.before('autolink', 'brace', readBrace);
  // Joined text would hide which characters were escaped.
  markdown.core.ruler.disable('text_join');

  return (specText) => markdown.parse(specText, {});
}

function readParameter(state: StateInline, silent: boolean): boolean {
  const parameterPattern = /<([A-Za-z_][A-Za-z0-9_]*)>/y;
  parameterPattern.lastIndex = state.pos;
  const parameter = parameterPattern.exec(state.src);
  if (!parameter) return false;
  const [whole, name] = parameter;

  if (!silent) {
    const token = state.push('variable', '', 0);
    token.content = `{${name}}`;
  }
  state.pos += whole.length;

  return true;
}

/** A brace means nothing in Gauge, so it is kept from starting a variable. */
function readBrace(state: StateInline, silent: boolean): boolean {
  if (state.src[state.pos] !== '{') return false;

  if (!silent) {
    const token = state.push('text_special', '', 0);
    token.content = '{';
  }
  state.pos += 1;

  return true;
}

/** In Gauge `*` lists steps that run in order, and it is the only step marker. */
function listOrderOf(token: Token): SpecListOrder | undefined {
  if (token.type === 'bullet_list_open' && token.markup === '*') return 'ordered';

  return undefined;
}

/** Tags have no place in the AST, so a tags line is reported instead of read as description. */
function tagsAsOther(block: Block): Block {
  if (block.kind !== 'paragraph') return block;
  const text = visibleText(block.words);

  return text.startsWith(GaugeLabel.Tags) ? { kind: 'other', lines: block.lines } : block;
}

function visibleText(words: SpecWord[]): string {
  const text = words.map((word) => word.text).join('');

  return text.trimStart();
}

/** A table before the first scenario drives every scenario, as a loop under `Scenarios` does. */
function gatherScenarios(nodes: SpecNode[]): SpecNode[] {
  const firstSection = nodes.findIndex((node) => node.kind === 'section');
  const openingEnd = firstSection === -1 ? nodes.length : firstSection;
  const opening = nodes.slice(0, openingEnd);
  const scenarioNodes = nodes.slice(openingEnd);
  const specTables = opening.filter((node) => node.kind === 'table');
  const heading = opening.filter((node) => node.kind !== 'table');
  const children = [...specTables, ...scenarioNodes];
  if (children.length === 0) return heading;

  const sectionWords: SpecWord[] = [{ kind: 'text', text: GaugeLabel.Scenarios }];
  const scenarios: SpecNode = { kind: 'section', words: sectionWords, lines: [], children };

  return [...heading, scenarios];
}
