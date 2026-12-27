# @computerwwwizards/acceptance-criteria-parser

Parses an acceptance criteria file into the format-agnostic BDD Spec AST.

```ts
import spec from './cart.spec.md?raw';
import { parseSpec } from '@computerwwwizards/acceptance-criteria-parser';

const ast = parseSpec(spec);
```

## License information

MIT © computerwwwizards
