import type { SpecWord } from '@computerwwwizards/spec-by-example-parser';
import { type DocumentItem, type DocumentNode, parseCaption, type SpecDocument, type SpecWriter, spellWords, visibleText } from './spec-document.ts';

const enum Gherkin {
  Feature = 'Feature:',
  Scenario = 'Scenario:',
  ScenarioOutline = 'Scenario Outline:',
  Examples = 'Examples:',
  AnyStep = '*',
  Comment = '#',
}

const enum Indent {
  Feature = 2,
  Scenario = 4,
  Examples = 6,
}

const enum SpecLabel {
  Scenarios = 'Scenarios',
  Loop = 'Loop',
}

type Section = Extract<DocumentNode, { kind: 'section' }>;

type Table = Extract<DocumentNode, { kind: 'table' }>;

type SourceOf = SpecDocument['sourceOf'];

export function createGherkinWriter(): SpecWriter {
  return { write, uncomment };
}

function uncomment(sourceLine: string): string {
  return sourceLine.replace(/^(\s*)#\s?/, '$1');
}

/**
 * Gherkin holds a feature, its description and its scenarios, each steps
 * and `Examples:` loops. Concepts, steps at once, nested steps, Data tables
 * and any other section have no Gherkin form, so they stay as `#` comments.
 * The description comes right after the feature, since a comment ends it.
 */
function write({ nodes, sourceOf }: SpecDocument): string {
  const titleIndex = nodes.findIndex((node) => node.kind === 'title');
  const beforeTitle = titleIndex === -1 ? [] : nodes.slice(0, titleIndex);
  const afterTitle = titleIndex === -1 ? nodes : nodes.slice(titleIndex + 1);
  const title = nodes[titleIndex];
  const paragraphs = afterTitle.filter((node) => node.kind === 'paragraph' && title !== undefined && isDescription(node.words));
  const rest = afterTitle.filter((node) => !paragraphs.includes(node));
  const openingComments = beforeTitle.map((node) => writeComments(sourceOf(node), 0));
  const feature = title?.kind === 'title' ? [[`${Gherkin.Feature} ${visibleText(title.words)}`]] : [];
  const description = paragraphs.map((paragraph) => ['words' in paragraph ? `  ${visibleText(paragraph.words)}` : '']);
  const indent = title ? Indent.Feature : 0;
  const body = rest.flatMap((node) => writeTopNode(node, indent, sourceOf));
  const blocks = [...openingComments, ...feature, ...description, ...body].filter((block) => block.length > 0);

  return blocks.length === 0 ? '' : `${blocks.map((block) => block.join('\n')).join('\n\n')}\n`;
}

function writeTopNode(node: DocumentNode, indent: number, sourceOf: SourceOf): string[][] {
  const isScenarios = node.kind === 'section' && visibleText(node.words) === SpecLabel.Scenarios && indent === Indent.Feature;
  if (!isScenarios) return [writeComments(sourceOf(node), indent)];
  const children = node.kind === 'section' ? node.children : [];

  return children.map((child) => (child.kind === 'section' ? writeScenario(child, sourceOf) : writeComments(sourceOf(child), Indent.Feature)));
}

/** The first list of steps in order is the scenario's steps, and every Loop table an `Examples:` block after them. */
function writeScenario(scenario: Section, sourceOf: SourceOf): string[] {
  const loops = scenario.children.filter((child): child is Table => child.kind === 'table' && isLoop(child));
  const loopNodes = new Set<DocumentNode>(loops);
  const steps = scenario.children.find((child) => child.kind === 'list' && child.order === 'ordered');
  const keyword = loops.length > 0 ? Gherkin.ScenarioOutline : Gherkin.Scenario;
  const heading = `${' '.repeat(Indent.Feature)}${keyword} ${visibleText(scenario.words)}`;
  const body = scenario.children.flatMap((child) => {
    if (loopNodes.has(child)) return [];
    if (child === steps && child.kind === 'list') return child.items.flatMap((item) => writeStep(item, sourceOf));

    return writeComments(sourceOf(child), Indent.Scenario);
  });
  const examples = loops.flatMap((loop) => ['', ...writeExamples(loop)]);

  return [heading, ...body, ...examples];
}

function writeStep(item: DocumentItem, sourceOf: SourceOf): string[] {
  const text = spellStep(item.words);
  if (text === undefined || text === '') return writeComments(sourceOf(item), Indent.Scenario);
  const pad = ' '.repeat(Indent.Scenario);
  const keywordLed = /^(Given|When|Then|And|But) /.test(text);
  const line = keywordLed ? `${pad}${text}` : `${pad}${Gherkin.AnyStep} ${text}`;
  const substeps = item.children.flatMap((child) => writeComments(sourceOf(child), Indent.Examples));

  return [line, ...substeps];
}

function writeExamples({ caption, header, rows }: Table): string[] {
  const { name = '' } = parseCaption(caption) ?? {};
  const escapedRows = [header, ...rows].map((row) => row.map(escapeCell));
  const widths = header.map((_, column) => {
    const lengths = escapedRows.map((row) => row[column]?.length ?? 0);

    return Math.max(...lengths);
  });
  const pad = ' '.repeat(Indent.Examples);
  const rowLines = escapedRows.map((row) => {
    const padded = row.map((cell, column) => cell.padEnd(widths[column] ?? 0));

    return `${pad}| ${padded.join(' | ')} |`;
  });
  const examplesLine = `${' '.repeat(Indent.Scenario)}${Gherkin.Examples} ${name}`.trimEnd();

  return [examplesLine, ...rowLines];
}

function isLoop({ caption, header }: Table): boolean {
  const parsed = parseCaption(caption);

  return parsed?.label === SpecLabel.Loop && header.length > 0;
}

/** Gherkin reads a description line that starts with `#`, `@` or a keyword as something else. */
function isDescription(words: readonly SpecWord[]): boolean {
  const text = visibleText(words);

  return text !== '' && !/^(#|@|(Background|Scenario|Scenario Outline|Scenario Template|Example|Examples|Scenarios|Rule):)/.test(text);
}

/**
 * A variable is written `<name>`. Gherkin has no escapes, so a step with an
 * escaped `{` or `"`, or with a `<name>` of its own, cannot be written.
 */
function spellStep(words: readonly SpecWord[]): string | undefined {
  const spelled = spellWords(words, (word) => (word.kind === 'escaped' && /[{"]/.test(word.text) ? undefined : word.text));
  if (spelled === undefined || /<[A-Za-z_][A-Za-z0-9_]*>/.test(spelled)) return undefined;

  return spelled.replace(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g, '<$1>');
}

function escapeCell(cell: string): string {
  return cell.replaceAll('\\', '\\\\').replaceAll('|', '\\|').replaceAll('\n', '\\n');
}

function writeComments(texts: readonly string[], indent: number): string[] {
  const pad = ' '.repeat(indent);

  return texts.map((text) => `${pad}${Gherkin.Comment} ${text}`);
}
