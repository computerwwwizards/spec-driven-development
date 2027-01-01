import { createSpecParser, defaultSpecRules, type ParseSpec, type SpecReader } from '@computerwwwizards/spec-by-example-parser';
import { createMarkdownItReader } from '@computerwwwizards/spec-by-example-readers/markdown-it';

export type FormatId = 'markdown' | 'yaml' | 'asciidoc';

export type SpecFormat = {
  id: FormatId;
  label: string;
  placeholder: string;
  loadReader: () => Promise<SpecReader>;
};

/**
 * Only the reader changes between formats: the rules and the AST stay the
 * same. Markdown ships in the page; the other readers download the first time
 * their format is chosen, since Asciidoctor alone outweighs the whole page.
 */
export function createFormats(): SpecFormat[] {
  return [
    { id: 'markdown', label: 'Markdown', placeholder: '# Write the title of your spec', loadReader: loadMarkdownReader },
    { id: 'yaml', label: 'YAML', placeholder: 'title: Write the title of your spec', loadReader: loadYamlReader },
    { id: 'asciidoc', label: 'AsciiDoc', placeholder: '= Write the title of your spec', loadReader: loadAsciidocReader },
  ];
}

export async function loadParser(format: SpecFormat): Promise<ParseSpec> {
  const read = await format.loadReader();
  const rules = defaultSpecRules();

  return createSpecParser({ rules, read });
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
