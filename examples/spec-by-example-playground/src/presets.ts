import complexAsciidoc from './specs/complex.spec.adoc?raw';
import complexJson from './specs/complex.spec.json?raw';
import complexMarkdown from './specs/complex.spec.md?raw';
import complexYaml from './specs/complex.spec.yaml?raw';
import simpleAsciidoc from './specs/simple.spec.adoc?raw';
import simpleJson from './specs/simple.spec.json?raw';
import simpleMarkdown from './specs/simple.spec.md?raw';
import simpleYaml from './specs/simple.spec.yaml?raw';
import type { FormatId } from './formats.ts';

export type Preset = {
  id: string;
  label: string;
  specTexts: Record<FormatId, string>;
};

export function createPresets(): Preset[] {
  return [
    {
      id: 'simple',
      label: 'Simple',
      specTexts: { markdown: simpleMarkdown, yaml: simpleYaml, asciidoc: simpleAsciidoc, json: simpleJson },
    },
    {
      id: 'complex',
      label: 'Complex',
      specTexts: { markdown: complexMarkdown, yaml: complexYaml, asciidoc: complexAsciidoc, json: complexJson },
    },
    { id: 'empty', label: 'Empty', specTexts: { markdown: '', yaml: '', asciidoc: '', json: '' } },
  ];
}
