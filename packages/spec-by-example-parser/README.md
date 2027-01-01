# @computerwwwizards/spec-by-example-parser

Parses specs written as Specification by Example into the format-agnostic BDD Spec AST.

```ts
import specText from './free-shipping.spec.md?raw';
import {
  createSpecParser,
  description,
  loop,
  scenario,
  steps,
  title,
} from '@computerwwwizards/spec-by-example-parser';
import { createMarkdownItReader } from '@computerwwwizards/spec-by-example-readers/markdown-it';

const specRules = [
  title(),
  description(),
  scenario({ under: 'Scenarios' }),
  steps({ list: 'ordered', mode: 'sequential' }),
  loop({ table: 'Loop' }),
];
const read = createMarkdownItReader();
const parseSpec = createSpecParser({ rules: specRules, read });

const ast = parseSpec(specText);
```

## License information

MIT © computerwwwizards
