import complexGherkin from './specs/complex.feature?raw';
import complexAsciidoc from './specs/complex.spec.adoc?raw';
import complexJson from './specs/complex.spec.json?raw';
import complexMarkdown from './specs/complex.spec.md?raw';
import complexYaml from './specs/complex.spec.yaml?raw';
import complexGauge from './specs/complex.spec?raw';
import simpleGherkin from './specs/simple.feature?raw';
import simpleAsciidoc from './specs/simple.spec.adoc?raw';
import simpleJson from './specs/simple.spec.json?raw';
import simpleMarkdown from './specs/simple.spec.md?raw';
import simpleYaml from './specs/simple.spec.yaml?raw';
import simpleGauge from './specs/simple.spec?raw';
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
      specTexts: { markdown: simpleMarkdown, yaml: simpleYaml, asciidoc: simpleAsciidoc, gherkin: simpleGherkin, json: simpleJson, gauge: simpleGauge },
    },
    {
      id: 'complex',
      label: 'Complex',
      specTexts: { markdown: complexMarkdown, yaml: complexYaml, asciidoc: complexAsciidoc, gherkin: complexGherkin, json: complexJson, gauge: complexGauge },
    },
    { id: 'empty', label: 'Empty', specTexts: { markdown: '', yaml: '', asciidoc: '', gherkin: '', json: '', gauge: '' } },
  ];
}
