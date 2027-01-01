import type { Feature, ScopeBindings } from './generated/ast.ts';
import { createSpecMarkdownReader } from './read-spec-markdown.ts';
import type { SpecLines, SpecNode, SpecReader } from './spec-reader.ts';
import type { ReadChildren, SpecPart, SpecPlace, SpecRule } from './spec-rules.ts';

export type * from './generated/ast.ts';
export type {
  SpecLines,
  SpecListItem,
  SpecListOrder,
  SpecNode,
  SpecReader,
  SpecWord,
} from './spec-reader.ts';
export type {
  ReadChildren,
  SectionOptions,
  SpecPart,
  SpecPlace,
  SpecRule,
  SpecVisit,
  StepsOptions,
  TableOptions,
} from './spec-rules.ts';
export {
  concept,
  data,
  defaultSpecRules,
  description,
  loop,
  scenario,
  steps,
  title,
} from './spec-rules.ts';

export type SpecAst = Feature & {
  unrecognized: { line: number; text: string }[];
};

export type ParseSpec = (specText: string) => SpecAst;

export type SpecParserOptions = {
  rules: SpecRule[];
  read?: SpecReader;
};

/**
 * Builds `parseSpec`. It never throws on a malformed spec: each line that no
 * rule recognizes goes to `unrecognized`, and reading goes on.
 */
export function createSpecParser({
  rules,
  read = createSpecMarkdownReader(),
}: SpecParserOptions): ParseSpec {
  return (specText) => {
    const nodes = read(specText);
    const { part, recognizedLines } = readNodes(nodes, rules);
    const unrecognized = listUnrecognized(specText, recognizedLines);

    return toSpecAst(part, unrecognized);
  };
}

/**
 * The first rule whose part joins what the place already has wins. A rule
 * that is turned down keeps none of the lines its children recognized, so
 * those lines are reported.
 */
function readNodes(
  nodes: readonly SpecNode[],
  rules: readonly SpecRule[],
): { part: SpecPart; recognizedLines: Set<number> } {
  const recognized: SpecLines[] = [];

  const askRules = (node: SpecNode, place: SpecPlace, current: SpecPart) => {
    for (const rule of rules) {
      const checkpoint = recognized.length;
      const found = rule({ node, place, readChildren });

      if (found && !partsConflict(current, found)) {
        recognized.push(node.lines);

        return joinParts(current, found);
      }
      recognized.length = checkpoint;
    }

    return undefined;
  };

  const readChildren: ReadChildren = (place, children) => {
    let part: SpecPart = {};

    for (const node of children) part = askRules(node, place, part) ?? part;

    return part;
  };

  const part = readChildren('feature', nodes);
  const recognizedLineList = recognized.flat();
  const recognizedLines = new Set(recognizedLineList);

  return { part, recognizedLines };
}

function partsConflict(current: SpecPart, found: SpecPart): boolean {
  const titleTwice = current.title !== undefined && found.title !== undefined;
  const bodyTwice = current.body !== undefined && found.body !== undefined;

  return titleTwice || bodyTwice || bindingsConflict(current.bindings, found.bindings);
}

function bindingsConflict(current: ScopeBindings = {}, found: ScopeBindings = {}): boolean {
  const loopTwice = current.loop !== undefined && found.loop !== undefined;
  const foundData = found.data ?? {};
  const currentNames = Object.keys(current.data ?? {});
  const nameTwice = currentNames.some((name) => Object.hasOwn(foundData, name));

  return loopTwice || nameTwice;
}

function joinParts(current: SpecPart, found: SpecPart): SpecPart {
  const title = current.title ?? found.title;
  const body = current.body ?? found.body;
  const bindings = joinBindings(current.bindings, found.bindings);

  return {
    ...(title !== undefined && { title }),
    description: [...(current.description ?? []), ...(found.description ?? [])],
    ...(bindings && { bindings }),
    concepts: [...(current.concepts ?? []), ...(found.concepts ?? [])],
    scenarios: [...(current.scenarios ?? []), ...(found.scenarios ?? [])],
    ...(body && { body }),
  };
}

function joinBindings(current?: ScopeBindings, found?: ScopeBindings): ScopeBindings | undefined {
  if (!current || !found) return current ?? found;
  const loop = current.loop ?? found.loop;
  const hasData = current.data !== undefined || found.data !== undefined;
  const data = hasData ? { ...current.data, ...found.data } : undefined;

  return { ...(data && { data }), ...(loop && { loop }) };
}

function listUnrecognized(
  specText: string,
  recognizedLines: Set<number>,
): SpecAst['unrecognized'] {
  const sourceLines = specText.split(/\r\n?|\n/);

  return sourceLines.flatMap((text, index) => {
    const line = index + 1;
    const isUnrecognized = text.trim() !== '' && !recognizedLines.has(line);

    return isUnrecognized ? [{ line, text }] : [];
  });
}

function toSpecAst(part: SpecPart, unrecognized: SpecAst['unrecognized']): SpecAst {
  const paragraphs = part.description ?? [];
  const description = paragraphs.join('\n\n');

  return {
    title: part.title ?? '',
    ...(description && { description }),
    concepts: part.concepts ?? [],
    ...(part.bindings && { bindings: part.bindings }),
    scenarios: part.scenarios ?? [],
    unrecognized,
  };
}
