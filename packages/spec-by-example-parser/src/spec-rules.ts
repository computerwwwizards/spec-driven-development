import type {
  Concept,
  ConceptSignatureSegment,
  ExecutionMode,
  Scenario,
  ScopeBindings,
  Segment,
  Step,
  StepBlock,
  Table,
} from './generated/ast.ts';
import type { SpecListItem, SpecListOrder, SpecNode, SpecWord } from './spec-reader.ts';

export type SpecPlace = 'feature' | 'concepts' | 'concept' | 'scenarios' | 'scenario' | 'step';

export interface SpecPart {
  title?: string;
  description?: string[];
  bindings?: ScopeBindings;
  concepts?: Concept[];
  scenarios?: Scenario[];
  body?: StepBlock;
}

export type ReadChildren = (place: SpecPlace, children: readonly SpecNode[]) => SpecPart;

export interface SpecVisit {
  node: SpecNode;
  place: SpecPlace;
  readChildren: ReadChildren;
}

/** Returns `undefined` for a node that is not its part, so the next rule can try it. */
export type SpecRule = (visit: SpecVisit) => SpecPart | undefined;

export interface SectionOptions {
  under: string;
}

export interface StepsOptions {
  list: SpecListOrder;
  mode: ExecutionMode;
}

export interface TableOptions {
  table: string;
}

type NamedTable = Table & { name: string };

export function title(): SpecRule {
  return ({ node, place }) => {
    if (place !== 'feature' || node.kind !== 'title') return undefined;
    const name = visibleText(node.words);

    return name ? { title: name } : undefined;
  };
}

export function description(): SpecRule {
  return ({ node, place }) => {
    if (place !== 'feature' || node.kind !== 'paragraph') return undefined;
    const paragraph = visibleText(node.words);

    return { description: [paragraph] };
  };
}

export function concept({ under }: SectionOptions): SpecRule {
  return ({ node, place, readChildren }) => {
    if (node.kind !== 'section') return undefined;
    const name = visibleText(node.words);

    if (place === 'feature') {
      return name === under ? readChildren('concepts', node.children) : undefined;
    }
    if (place !== 'concepts' || !name) return undefined;

    const { body, bindings } = readChildren('concept', node.children);
    if (!body) return undefined;
    const signature = toSignature(node.words);
    const found: Concept = { signature, ...(bindings && { bindings }), body };

    return { concepts: [found] };
  };
}

export function scenario({ under }: SectionOptions): SpecRule {
  return ({ node, place, readChildren }) => {
    if (node.kind !== 'section') return undefined;
    const name = visibleText(node.words);

    if (place === 'feature') {
      return name === under ? readChildren('scenarios', node.children) : undefined;
    }
    if (place !== 'scenarios' || !name) return undefined;

    const { body, bindings } = readChildren('scenario', node.children);
    if (!body) return undefined;
    const found: Scenario = { name, ...(bindings && { bindings }), body };

    return { scenarios: [found] };
  };
}

export function steps({ list, mode }: StepsOptions): SpecRule {
  return ({ node, place, readChildren }) => {
    if (!holdsSteps(place) || node.kind !== 'list' || node.order !== list) return undefined;
    const itemsWithText = node.items.filter(({ words }) => visibleText(words) !== '');
    const stepList = itemsWithText.map((item) => toStep(item, readChildren));
    if (stepList.length === 0) return undefined;

    return { body: { mode, steps: stepList } };
  };
}

export function loop({ table }: TableOptions): SpecRule {
  return ({ node, place }) => {
    if (!holdsBindings(place) || node.kind !== 'table') return undefined;
    const found = readNamedTable(node, table);
    if (!found || found.rows.length === 0) return undefined;

    return { bindings: { loop: found } };
  };
}

export function data({ table }: TableOptions): SpecRule {
  return ({ node, place }) => {
    if (!holdsBindings(place) || node.kind !== 'table') return undefined;
    const found = readNamedTable(node, table);
    if (!found) return undefined;
    const { name, columns, rows } = found;

    return { bindings: { data: { [name]: { columns, rows } } } };
  };
}

export function defaultSpecRules(): SpecRule[] {
  return [
    title(),
    description(),
    concept({ under: 'Concepts' }),
    scenario({ under: 'Scenarios' }),
    steps({ list: 'ordered', mode: 'sequential' }),
    steps({ list: 'unordered', mode: 'concurrent' }),
    loop({ table: 'Loop' }),
    data({ table: 'Data' }),
  ];
}

function holdsSteps(place: SpecPlace): boolean {
  return place === 'concept' || place === 'scenario' || place === 'step';
}

function holdsBindings(place: SpecPlace): boolean {
  return place === 'concept' || place === 'scenarios' || place === 'scenario' || place === 'step';
}

function toStep({ words, children }: SpecListItem, readChildren: ReadChildren): Step {
  const text = toStepText(words);
  const { body: substeps, bindings } = readChildren('step', children);

  return { text, ...(bindings && { bindings }), ...(substeps && { substeps }) };
}

function readNamedTable(
  node: Extract<SpecNode, { kind: 'table' }>,
  label: string,
): NamedTable | undefined {
  const separator = node.caption.indexOf(':');
  if (separator === -1 || node.caption.slice(0, separator) !== label) return undefined;

  const name = node.caption.slice(separator + 1).trim();
  const columns = node.header;
  const uniqueColumns = new Set(columns);
  const hasValidColumns = columns.every(isIdentifier) && uniqueColumns.size === columns.length;
  if (!isIdentifier(name) || !hasValidColumns) return undefined;

  return { name, columns, rows: node.rows };
}

function isIdentifier(text: string): boolean {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(text);
}

function visibleText(words: readonly SpecWord[]): string {
  const text = words.map((word) => word.text).join('');

  return collapseWhitespace(text).trim();
}

function collapseWhitespace(text: string): string {
  return text.replace(/[ \t\r\n]+/g, ' ');
}

function toStepText(words: readonly SpecWord[]): Segment[] {
  const variableOrLiteral = /\{([A-Za-z_][A-Za-z0-9_]*)\}|"([^"]*)"/g;
  const segments = splitPhrase(words, variableOrLiteral);

  return tidySegments(segments);
}

function toSignature(words: readonly SpecWord[]): ConceptSignatureSegment[] {
  const parameter = /\{([A-Za-z_][A-Za-z0-9_]*)\}/g;
  const segments = splitPhrase(words, parameter);
  const tidy = tidySegments(segments);

  return tidy.map((segment): ConceptSignatureSegment => {
    if (segment.kind === 'var') return { kind: 'param', name: segment.name };
    if (segment.kind === 'literal') return { kind: 'text', value: `"${segment.value}"` };

    return segment;
  });
}

/** `pattern` captures a variable name in group 1 and a literal value in group 2. */
function splitPhrase(words: readonly SpecWord[], pattern: RegExp): Segment[] {
  const text = words.map((word) => word.text).join('');
  const escapedOffsets = offsetsOfEscaped(words);
  const segments: Segment[] = [];
  let textStart = 0;
  let match = pattern.exec(text);

  while (match) {
    if (escapedOffsets.has(match.index)) {
      pattern.lastIndex = match.index + 1;
      match = pattern.exec(text);
      continue;
    }
    const before = text.slice(textStart, match.index);
    const [whole, variableName, literalValue] = match;

    if (before) segments.push({ kind: 'text', value: before });
    if (variableName !== undefined) segments.push({ kind: 'var', name: variableName });
    if (literalValue !== undefined) segments.push({ kind: 'literal', value: literalValue });
    textStart = match.index + whole.length;
    match = pattern.exec(text);
  }

  const rest = text.slice(textStart);
  if (rest) segments.push({ kind: 'text', value: rest });

  return segments;
}

function offsetsOfEscaped(words: readonly SpecWord[]): Set<number> {
  const offsets = new Set<number>();
  let offset = 0;

  for (const word of words) {
    if (word.kind === 'escaped') {
      for (let index = 0; index < word.text.length; index++) offsets.add(offset + index);
    }
    offset += word.text.length;
  }

  return offsets;
}

/** Canonicalizes text segments as `ast.tsp` requires. */
function tidySegments(segments: readonly Segment[]): Segment[] {
  const joined: Segment[] = [];

  for (const segment of segments) {
    const last = joined.at(-1);
    if (segment.kind === 'text' && last?.kind === 'text') {
      const value = last.value + segment.value;
      joined[joined.length - 1] = { kind: 'text', value };
      continue;
    }
    joined.push(segment);
  }

  const lastIndex = joined.length - 1;
  const trimmed = joined.map((segment, index): Segment => {
    if (segment.kind !== 'text') return segment;
    const collapsed = collapseWhitespace(segment.value);
    const startTrimmed = index === 0 ? collapsed.trimStart() : collapsed;
    const value = index === lastIndex ? startTrimmed.trimEnd() : startTrimmed;

    return { kind: 'text', value };
  });

  return trimmed.filter((segment) => segment.kind !== 'text' || segment.value !== '');
}
