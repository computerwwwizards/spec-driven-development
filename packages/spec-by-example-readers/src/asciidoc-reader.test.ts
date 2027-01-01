import { readFileSync } from 'node:fs';
import {
  createSpecParser,
  defaultSpecRules,
  type ParseSpec,
  type SpecAst,
  type SpecReader,
} from '@computerwwwizards/spec-by-example-parser';
import createFeature, { type StepRegistrationFn } from '@computerwwwizards/spec-glue';
import { expect, it } from 'vitest';
import { createAsciidocReader } from './asciidoc-reader.ts';
import { createMarkdownItReader } from './markdown-it-reader.ts';
import specMarkdown from './asciidoc-reader.spec.md?raw';

for (const specScenario of createFeature(specMarkdown).scenarios.values()) {
  bindSteps(specScenario.Step);

  it(specScenario.title, () => specScenario.run(), 60_000);
}

function bindSteps(Step: StepRegistrationFn) {
  const readFixture = (file: string) => {
    const fixtureUrl = new URL(`./fixtures/${file}`, import.meta.url);

    return readFileSync(fixtureUrl, 'utf8');
  };
  const parseWith = (read: SpecReader): ParseSpec => {
    const specRules = defaultSpecRules();

    return createSpecParser({ rules: specRules, read });
  };
  const checkedLines: number[] = [];

  Step('the developer parses the AsciiDoc spec {file}', ({ file }, { store }) => {
    const asciidocReader = createAsciidocReader();
    const parseSpec = parseWith(asciidocReader);
    const specText = readFixture(file);
    const ast = parseSpec(specText);

    store.register('ast', ast);
  });

  Step('line {line} is unrecognized: {text}', ({ line, text }, { store }) => {
    const { unrecognized } = store.get<SpecAst>('ast');
    const lineNumber = Number(line);
    const unrecognizedLine = { line: lineNumber, text };

    expect(unrecognized).toContainEqual(unrecognizedLine);
    checkedLines.push(lineNumber);
  });

  Step('no other line is unrecognized', (_, { store }) => {
    const { unrecognized } = store.get<SpecAst>('ast');
    const reportedLines = unrecognized.map(({ line }) => line);

    expect(reportedLines).toEqual(checkedLines);
  });

  Step('the AST is the one the Markdown spec {file} gives', ({ file }, { store }) => {
    const markdownReader = createMarkdownItReader();
    const parseMarkdown = parseWith(markdownReader);
    const markdownText = readFixture(file);
    const expectedAst = parseMarkdown(markdownText);

    expect(expectedAst.unrecognized).toEqual([]);
    expect(store.get<SpecAst>('ast')).toEqual(expectedAst);
  });

  Step('the rest of the AST is the one the Markdown spec {file} gives', ({ file }, { store }) => {
    const markdownReader = createMarkdownItReader();
    const parseMarkdown = parseWith(markdownReader);
    const markdownText = readFixture(file);
    const markdownAst = parseMarkdown(markdownText);
    const ast = store.get<SpecAst>('ast');
    const expectedAst = { ...markdownAst, unrecognized: ast.unrecognized };

    expect(ast).toEqual(expectedAst);
  });
}
