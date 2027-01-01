import { createSpecParser, defaultSpecRules, type ParseSpec, type SpecReader } from '@computerwwwizards/spec-by-example-parser';
import { createMarkdownItReader } from '@computerwwwizards/spec-by-example-readers/markdown-it';
import { createAsciidocWriter } from './writers/asciidoc-writer.ts';
import { createGaugeWriter } from './writers/gauge-writer.ts';
import { createGherkinWriter } from './writers/gherkin-writer.ts';
import { createJsonWriter } from './writers/json-writer.ts';
import { createMarkdownWriter } from './writers/markdown-writer.ts';
import { type SpecWriter, toSpecDocument } from './writers/spec-document.ts';
import { createYamlWriter } from './writers/yaml-writer.ts';

export type FormatId = 'markdown' | 'yaml' | 'asciidoc' | 'gherkin' | 'json' | 'gauge';

export type SpecFormat = {
  id: FormatId;
  label: string;
  placeholder: string;
  loadReader: () => Promise<SpecReader>;
  createWriter: () => SpecWriter;
};

/**
 * Only the reader changes between formats: the rules and the AST stay the
 * same. Markdown ships in the page; the other readers download the first time
 * their format is chosen, since Asciidoctor alone outweighs the whole page.
 */
export function createFormats(): SpecFormat[] {
  return [
    { id: 'markdown', label: 'Markdown', placeholder: '# Write the title of your spec', loadReader: loadMarkdownReader, createWriter: createMarkdownWriter },
    { id: 'yaml', label: 'YAML', placeholder: 'title: Write the title of your spec', loadReader: loadYamlReader, createWriter: createYamlWriter },
    { id: 'asciidoc', label: 'AsciiDoc', placeholder: '= Write the title of your spec', loadReader: loadAsciidocReader, createWriter: createAsciidocWriter },
    { id: 'gherkin', label: 'Gherkin', placeholder: 'Feature: Write the title of your spec', loadReader: loadGherkinReader, createWriter: createGherkinWriter },
    { id: 'json', label: 'JSON', placeholder: '{ "title": "Write the title of your spec" }', loadReader: loadJsonReader, createWriter: createJsonWriter },
    { id: 'gauge', label: 'Gauge', placeholder: '# Write the title of your spec', loadReader: loadGaugeReader, createWriter: createGaugeWriter },
  ];
}

export async function loadParser(format: SpecFormat): Promise<ParseSpec> {
  const read = await format.loadReader();

  return createParser(read);
}

export function createParser(read: SpecReader): ParseSpec {
  const rules = defaultSpecRules();

  return createSpecParser({ rules, read });
}

export type Transcoding = {
  read: SpecReader;
  from: SpecFormat;
  to: SpecFormat;
};

/**
 * Rewrites a spec in another format: the old format's reader reads it and the
 * new format's writer writes it, so only the old reader needs to be loaded.
 */
export function transcode(specText: string, { read, from, to }: Transcoding): string {
  const nodes = read(specText);
  const { uncomment } = from.createWriter();
  const document = toSpecDocument(nodes, specText, uncomment);
  const { write } = to.createWriter();

  return write(document);
}

async function loadMarkdownReader() {
  return createMarkdownItReader();
}

async function loadYamlReader() {
  const { createYamlReader } = await import('@computerwwwizards/spec-by-example-readers/yaml');

  return createYamlReader();
}

async function loadAsciidocReader() {
  const { createAsciidocReader } = await import('@computerwwwizards/spec-by-example-readers/asciidoc');

  return createAsciidocReader();
}

async function loadGherkinReader() {
  const { createGherkinReader } = await import('@computerwwwizards/spec-by-example-readers/gherkin');

  return createGherkinReader();
}

async function loadJsonReader() {
  const { createJsonReader } = await import('@computerwwwizards/spec-by-example-readers/json');

  return createJsonReader();
}

async function loadGaugeReader() {
  const { createGaugeReader } = await import('@computerwwwizards/spec-by-example-readers/gauge');

  return createGaugeReader();
}
