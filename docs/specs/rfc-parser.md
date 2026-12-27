# Parser: from spec to IR

- Feature Name: `acceptance-criteria-parser`
- Start Date: 2026-12-24
- RFC PR:
- Issue:

## Motivation

1. Provide structured information to debug and validate before running (AOT).
2. Provide structured information for other tools in the future.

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
//       id: 's0',
//       name: 'Add products to the cart',
//       bindings: {
//         loop: {
//           columns: ['product'],
//           rows: [
//             { id: 's0.r0', cells: ['shirt'] },
//             { id: 's0.r1', cells: ['pants'] },
//           ],
//         },
//       },
//       body: {
//         mode: 'sequential',
//         steps: [
//           { id: 's0.0', text: [{ kind: 'text', value: 'the cart is empty' }] },
//           { id: 's0.1', text: [
//             { kind: 'text', value: 'the customer adds ' },
//             { kind: 'var', name: 'product' },
//             { kind: 'text', value: ' to the cart' },
//           ] },
//           { id: 's0.2', text: [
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
