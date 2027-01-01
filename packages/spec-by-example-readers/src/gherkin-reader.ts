import type {
  SpecListItem,
  SpecNode,
  SpecReader,
  SpecWord,
} from '@computerwwwizards/spec-by-example-parser';
import { AstBuilder, Errors, GherkinClassicTokenMatcher, Parser } from '@cucumber/gherkin';
import { splitSourceLines } from './spec-blocks.ts';

type GherkinDocument = ReturnType<InstanceType<typeof Parser>['parse']>;
type Feature = NonNullable<GherkinDocument['feature']>;
type Scenario = NonNullable<Feature['children'][number]['scenario']>;
type Step = Scenario['steps'][number];
type Examples = Scenario['examples'][number];
type TableRow = Examples['tableBody'][number];

type ParseGherkin = (gherkinText: string) => GherkinDocument;

const enum SpecLabel {
  Scenarios = 'Scenarios',
  Loop = 'Loop',
}

const enum StepKeyword {
  Any = '* ',
}

/**
 * Gherkin holds scenarios straight under the feature, and the rules read them
 * under a `Scenarios` section, so the reader opens that section, with no line
 * of its own. An `Examples:` table is a `Loop:` table named by its title, and
 * `<total>` is the variable `{total}`. Backgrounds, `Rule:` blocks, tags,
 * comments, scenario descriptions, data tables and doc strings have no place
 * in the AST, so no node holds their lines and they are reported.
 */
export function createGherkinReader(): SpecReader {
  let parse: ParseGherkin | undefined;

  return (specText) => {
    parse ??= createParser();
    const sourceLines = splitSourceLines(specText);
    const { document, keptLines } = parseLeavingOutErrors(parse, sourceLines);
    const { feature } = document;
    if (!feature) return [];

    return toFeatureNodes(feature, keptLines);
  };
}

function createParser(): ParseGherkin {
  let nextId = 0;
  const newId = () => String(nextId++);
  const builder = new AstBuilder(newId);
  const matcher = new GherkinClassicTokenMatcher();
  const parser = new Parser(builder, matcher);
  parser.stopAtFirstError = false;

  return (gherkinText) => parser.parse(gherkinText);
}

/**
 * Gherkin gives no document when a line breaks its grammar, so each line it
 * blames is blanked and the text is read again, keeping the line numbers. A
 * blanked line is in no node, so it is reported. The end of the text, which
 * holds no line, passes the blame to the last line left. The description is
 * matched against the kept lines, so it never takes a blanked line's number.
 */
function parseLeavingOutErrors(
  parse: ParseGherkin,
  sourceLines: readonly string[],
): { document: GherkinDocument; keptLines: readonly string[] } {
  const keptLines = [...sourceLines];

  for (;;) {
    const keptText = keptLines.join('\n');
    try {
      const document = parse(keptText);

      return { document, keptLines };
    } catch (error) {
      if (!(error instanceof Errors.CompositeParserException)) throw error;
      const blamedIndexes = error.errors.map((lineError) => blamedIndexOf(lineError, keptLines));
      if (blamedIndexes.includes(-1)) throw error;
      for (const blamedIndex of blamedIndexes) keptLines[blamedIndex] = '';
    }
  }
}

function blamedIndexOf(lineError: Error, keptLines: readonly string[]): number {
  const line = lineError instanceof Errors.GherkinException ? lineError.location?.line : undefined;
  const index = (line ?? 0) - 1;
  const lineText = keptLines[index] ?? '';
  if (lineText.trim() !== '') return index;

  return keptLines.findLastIndex((keptLine) => keptLine.trim() !== '');
}

function toFeatureNodes(feature: Feature, sourceLines: readonly string[]): SpecNode[] {
  const titleWords = toWords(feature.name);
  const featureLine = feature.location.line;
  const titleNode: SpecNode = { kind: 'title', words: titleWords, lines: [featureLine] };
  const paragraphs = toParagraphs(feature.description, featureLine, sourceLines);
  const scenarioList = feature.children.flatMap(({ scenario }) => (scenario ? [scenario] : []));
  if (scenarioList.length === 0) return [titleNode, ...paragraphs];

  const scenarioNodes = scenarioList.map(toScenarioNode);
  const sectionWords = toWords(SpecLabel.Scenarios);
  const scenariosNode: SpecNode = { kind: 'section', words: sectionWords, lines: [], children: scenarioNodes };

  return [titleNode, ...paragraphs, scenariosNode];
}

/**
 * Gherkin gives the description as one text without lines or comments, so its
 * lines are the lines after the feature that are neither blank nor comments.
 */
function toParagraphs(description: string, featureLine: number, sourceLines: readonly string[]): SpecNode[] {
  const groups: { texts: string[]; lines: number[] }[] = [];
  let sourceIndex = featureLine;
  let startsParagraph = true;

  for (const descriptionLine of description.split('\n')) {
    const text = descriptionLine.trim();
    if (!text) {
      startsParagraph = true;
      continue;
    }
    while (isBlankOrComment(sourceLines[sourceIndex])) sourceIndex++;
    sourceIndex++;
    if (startsParagraph) groups.push({ texts: [], lines: [] });
    startsParagraph = false;
    const group = groups.at(-1);
    group?.texts.push(text);
    group?.lines.push(sourceIndex);
  }

  return groups.map(({ texts, lines }): SpecNode => {
    const joined = texts.join('\n');
    const words = toWords(joined);

    return { kind: 'paragraph', words, lines };
  });
}

function isBlankOrComment(sourceLine: string | undefined): boolean {
  if (sourceLine === undefined) return false;
  const text = sourceLine.trim();

  return text === '' || text.startsWith('#');
}

function toScenarioNode(scenario: Scenario): SpecNode {
  const words = toWords(scenario.name);
  const lines = [scenario.location.line];
  const tables = scenario.examples.flatMap(toLoopTables);
  const stepItems = scenario.steps.map(toStepItem);
  // A step with no text is no step, so its line stays out and is reported.
  const stepLines = scenario.steps.flatMap((step, index) =>
    stepItems[index]?.words.length ? [step.location.line] : [],
  );
  const stepList: SpecNode[] =
    stepItems.length > 0 ? [{ kind: 'list', order: 'ordered', items: stepItems, lines: stepLines }] : [];
  const children = [...tables, ...stepList];

  return { kind: 'section', words, lines, children };
}

/** A keyword other than `*` stays in the text, so nothing is lost when the spec moves to another format. */
function toStepItem(step: Step): SpecListItem {
  const keyword = step.keyword === StepKeyword.Any ? '' : step.keyword;
  const stepText = keyword + step.text;
  const withVariables = stepText.replace(/<([A-Za-z_][A-Za-z0-9_]*)>/g, '{$1}');
  const words = toWords(withVariables);

  return { words, children: [] };
}

function toLoopTables(examples: Examples): SpecNode[] {
  const caption = `${SpecLabel.Loop}: ${examples.name}`;
  const { tableHeader, tableBody } = examples;
  if (!tableHeader) return [];

  const header = cellsOf(tableHeader);
  const rows = tableBody.map(cellsOf);
  const examplesLine = examples.location.line;
  const rowLines = [tableHeader, ...tableBody].map((row) => row.location.line);
  const lines = [examplesLine, ...rowLines];

  return [{ kind: 'table', caption, header, rows, lines }];
}

function cellsOf(row: TableRow): string[] {
  return row.cells.map((cell) => cell.value);
}

function toWords(text: string): SpecWord[] {
  return text ? [{ kind: 'text', text }] : [];
}
