# Parser: from spec to IR

- Feature Name: `acceptance-criteria-parser`
- Start Date: 2026-12-24
- RFC PR:
- Issue:

## Motivation

1. Translate Specification by Example into the [AST](../../../docs/specs/ast.tsp), so a spec can be bound to an executable process without committing early to a tool such as a test runner.

## Guide-level explanation

### Interface

```ts
type SpecParser = (source: string) => UncheckedFeature;

export const parseSpec: SpecParser = /* concrete implementation: Markdown with mdast */;
```

### Usage example

`cart.spec.md`

```md
# Cart

## Scenarios

### Add products to the cart

| product |
| ------- |
| shirt   |
| pants   |

: Loop: products

1. the cart is empty
2. the customer adds {product} to the cart
3. the cart contains {product}
```

```ts
import spec from './cart.spec.md?raw';
import { parseSpec } from '@computerwwwizards/acceptance-criteria-parser';

const ast = parseSpec(spec);
// ast → {
//   title: 'Cart',
//   concepts: [],
//   scenarios: [
//     {
//       name: 'Add products to the cart',
//       bindings: {
//         loop: {
//           columns: ['product'],
//           rows: [['shirt'], ['pants']],
//         },
//       },
//       body: {
//         mode: 'sequential',
//         steps: [
//           { text: [{ kind: 'text', value: 'the cart is empty' }] },
//           { text: [
//             { kind: 'text', value: 'the customer adds ' },
//             { kind: 'var', name: 'product' },
//             { kind: 'text', value: ' to the cart' },
//           ] },
//           { text: [
//             { kind: 'text', value: 'the cart contains ' },
//             { kind: 'var', name: 'product' },
//           ] },
//         ],
//       },
//     },
//   ],
// }
```

## Future possibilities

- A linter.
