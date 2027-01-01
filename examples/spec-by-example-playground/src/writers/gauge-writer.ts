import type { SpecWord } from '@computerwwwizards/spec-by-example-parser';
import { escapeMarkdown, escapePunctuation, type MarkdownDialect, writeMarkdown } from './markdown-writer.ts';
import { type DocumentNode, type SpecDocument, type SpecWriter, spellWords, toUnread, visibleText } from './spec-document.ts';

const enum SectionName {
  Scenarios = 'Scenarios',
}

export function createGaugeWriter(): SpecWriter {
  const dialect: MarkdownDialect = { spell: spellGaugeWords, markerOf: gaugeMarkerOf, comment: quoteComment };
  const write = (document: SpecDocument) => {
    const nodes = toGaugeNodes(document.nodes);

    return writeMarkdown({ ...document, nodes }, dialect);
  };

  return { write, uncomment };
}

function uncomment(sourceLine: string): string {
  return sourceLine.replace(/^(\s*)>\s?/, '$1');
}

/**
 * Any text Gauge does not read is a comment, but a paragraph before the first
 * scenario is the description and a line that starts with `*` is a step, so a
 * line Gauge cannot hold is quoted with `>`: a quote is never either.
 */
function quoteComment(text: string): string {
  return `> ${text}`;
}

function gaugeMarkerOf(): string {
  return '*';
}

/**
 * Gauge writes each scenario as a `##` heading with no section around it,
 * and a table before the first scenario loops every scenario. It keeps
 * concepts in files of their own and has no steps at once, so those stay as
 * comments, as does any other section or a table outside the scenarios.
 */
function toGaugeNodes(nodes: readonly DocumentNode[]): DocumentNode[] {
  const gaugeNodes = nodes.flatMap((node): DocumentNode[] => {
    if (node.kind === 'section' && visibleText(node.words) === SectionName.Scenarios) return node.children.map(toScenarioPart);
    if (node.kind === 'section' || node.kind === 'table') return [toUnread(node)];

    return [node];
  });

  return gaugeNodes.map(withoutStepsAtOnce);
}

function toScenarioPart(node: DocumentNode): DocumentNode {
  return node.kind === 'section' || node.kind === 'table' ? node : toUnread(node);
}

function withoutStepsAtOnce(node: DocumentNode): DocumentNode {
  switch (node.kind) {
    case 'section':
      return { ...node, children: node.children.map(withoutStepsAtOnce) };
    case 'list': {
      if (node.order === 'unordered') return toUnread(node);
      const items = node.items.map((item) => ({ ...item, children: item.children.map(withoutStepsAtOnce) }));

      return { ...node, items };
    }
    default:
      return node;
  }
}

/**
 * A variable is written `<name>`, and a brace is always a brace in Gauge, so
 * an escaped `{` needs no mark. The rest is spelled as in Markdown, since
 * Gauge reads Markdown.
 */
function spellGaugeWords(words: readonly SpecWord[]): string {
  const text = words.map((word) => word.text).join('');
  const variables = variableSpans(text);
  const escapedOffsets = new Set<number>();
  let wordStart = 0;
  for (const word of words) {
    if (word.kind === 'escaped') for (let index = 0; index < word.text.length; index++) escapedOffsets.add(wordStart + index);
    wordStart += word.text.length;
  }
  const readVariables = variables.filter(({ start }) => !escapedOffsets.has(start));
  const isInVariable = (at: number) => readVariables.some(({ start, end }) => at >= start && at < end);

  return spellWords(words, (word, offset) => (word.kind === 'escaped' ? spellEscaped(word.text) : spellText(word.text, offset, isInVariable))) ?? '';
}

function spellEscaped(text: string): string {
  const escaped = escapePunctuation(text);

  return escaped.replaceAll('\\{', '{');
}

function spellText(text: string, offset: number, isInVariable: (at: number) => boolean): string {
  const pieces: string[] = [];
  let plain = '';

  for (let index = 0; index < text.length; index++) {
    const character = text.charAt(index);
    if (!isInVariable(offset + index)) {
      plain += character;
      continue;
    }
    pieces.push(escapeMarkdown(plain));
    plain = '';
    pieces.push(toVariableMark(character));
  }
  pieces.push(escapeMarkdown(plain));

  return pieces.join('');
}

function toVariableMark(character: string): string {
  if (character === '{') return '<';

  return character === '}' ? '>' : character;
}

function variableSpans(text: string): { start: number; end: number }[] {
  const variables = text.matchAll(/\{[A-Za-z_][A-Za-z0-9_]*\}/g);

  return Array.from(variables, ({ index, 0: whole }) => ({ start: index, end: index + whole.length }));
}
