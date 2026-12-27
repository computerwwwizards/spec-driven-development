# @computerwwwizards/acceptance-criteria-parser

Parses an acceptance criteria file into the format-agnostic BDD Spec AST.

```ts
import spec from './cart.spec.md?raw';
import { parseSpec } from '@computerwwwizards/acceptance-criteria-parser';

const ast = parseSpec(spec);
```

`parseSpec` is not implemented yet and throws. The package stays `private` until it parses.

## AST types

The types come from [`docs/specs/ast.tsp`](../../docs/specs/ast.tsp). `pnpm generate` compiles it to JSON Schema and then to `src/generated/ast.ts`. `pnpm build` runs it first. Git ignores the output, so run it once after you clone to get types in your editor.

## Acceptance criteria

`src/parse-spec.test.ts` reads its cases from [`docs/specs/parse-spec.spec.md`](../../docs/specs/parse-spec.spec.md) and its files from `docs/specs/fixtures`.

## License information

MIT © computerwwwizards
