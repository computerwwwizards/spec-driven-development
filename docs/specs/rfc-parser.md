# Parser: from spec to IR

- Feature Name: `acceptance-criteria-parser`
- Start Date: 2026-12-24
- RFC PR:
- Issue:

## Motivation

1. Provide structured information to debug and validate before running (AOT).
2. Provide structured information for other tools in the future.

## Guide-level explanation

### Interfaces

```ts
type SpecParser = (source: string, file: string) => {
  ast: UncheckedFeature;
  locations: Locations;
};

type SpecChecker = (ast: UncheckedFeature) =>
  | { ok: true; feature: Feature; diagnostics: Diagnostic[] }
  | { ok: false; diagnostics: Diagnostic[] };

type Diagnostic = {
  nodeId: NodeId; // a scenario, a concept, a step or a table row
  severity: 'error' | 'warning';
  message: string;
};

export const parseMarkdown: SpecParser = /* concrete implementation: Markdown with mdast */;
export const checkFeature: SpecChecker = /* concrete implementation: the Alloy rules */;
```

### Usage example

`cart.spec.md`

```md
# Cart

## Scenarios

### Add products to the cart
1. the cart is empty
2. the customer adds "shirt" to the cart
3. the customer adds "pants" to the cart
4. the cart contains "shirt" and "pants"
```

```ts
import spec from './cart.spec.md?raw';
import { parseMarkdown, checkFeature } from '@computerwwwizards/bdd-parsers';
import createFeature from '@computerwwwizards/spec-glue';

const { ast, locations } = parseMarkdown(spec, 'cart.spec.md');
// ast → UncheckedFeature
// ast → {
//   title: 'Cart',
//   concepts: [],
//   scenarios: [
//     {
//       id: 's0',
//       name: 'Add products to the cart',
//       body: {
//         mode: 'sequential',
//         steps: [
//           { id: 's0.0', text: [{ kind: 'text', value: 'the cart is empty' }] },
//           { id: 's0.1', text: [
//             { kind: 'text', value: 'the customer adds ' },
//             { kind: 'literal', value: 'shirt' },
//             { kind: 'text', value: ' to the cart' },
//           ] },
//           { id: 's0.2', text: [
//             { kind: 'text', value: 'the customer adds ' },
//             { kind: 'literal', value: 'pants' },
//             { kind: 'text', value: ' to the cart' },
//           ] },
//           { id: 's0.3', text: [
//             { kind: 'text', value: 'the cart contains ' },
//             { kind: 'literal', value: 'shirt' },
//             { kind: 'text', value: ' and ' },
//             { kind: 'literal', value: 'pants' },
//           ] },
//         ],
//       },
//     },
//   ],
// }

// locations → Map {
//   's0'   => { file: 'cart.spec.md', line: 5, column: 1, endLine: 9, endColumn: 41 },
//   's0.0' => { file: 'cart.spec.md', line: 6, column: 1, endLine: 6, endColumn: 21 },
//   's0.1' => { file: 'cart.spec.md', line: 7, column: 1, endLine: 7, endColumn: 41 },
//   's0.2' => { file: 'cart.spec.md', line: 8, column: 1, endLine: 8, endColumn: 41 },
//   's0.3' => { file: 'cart.spec.md', line: 9, column: 1, endLine: 9, endColumn: 41 },
// }

const result = checkFeature(ast);
// result → { ok: true, feature: Feature, diagnostics: [] }

createFeature(result.feature, (Scenario) => { /* ... */ }); // ✓ Feature satisfies the Alloy model
createFeature(ast, (Scenario) => { /* ... */ });            // ✗ type error: UncheckedFeature
```

### Error example

`cart.spec.md` has two mistakes on purpose: a table row with an extra cell (line 10) and a variable with no value (line 15). Both are reported by `checkFeature`.

```md
# Cart

## Scenarios

### Add products to the cart
1. the customer adds {product} to the cart

   | product |
   |---------|
   | shirt   | 30 |

   : Loop: products

### Empty the cart
1. the customer adds {product} to the cart
2. the customer empties the cart
```

```ts
const { ast, locations } = parseMarkdown(spec, 'cart.spec.md');
// ast → {
//   title: 'Cart',
//   concepts: [],
//   scenarios: [
//     {
//       id: 's0',
//       name: 'Add products to the cart',
//       body: {
//         mode: 'sequential',
//         steps: [
//           { id: 's0.0',
//             text: [
//               { kind: 'text', value: 'the customer adds ' },
//               { kind: 'var', name: 'product' },
//               { kind: 'text', value: ' to the cart' },
//             ],
//             bindings: {
//               loop: { columns: ['product'], rows: [{ id: 's0.0.r0', cells: ['shirt', '30'] }] },
//             },
//           },
//         ],
//       },
//     },
//     {
//       id: 's1',
//       name: 'Empty the cart',
//       body: {
//         mode: 'sequential',
//         steps: [
//           { id: 's1.0', text: [
//             { kind: 'text', value: 'the customer adds ' },
//             { kind: 'var', name: 'product' },
//             { kind: 'text', value: ' to the cart' },
//           ] },
//           { id: 's1.1', text: [{ kind: 'text', value: 'the customer empties the cart' }] },
//         ],
//       },
//     },
//   ],
// }

// locations → Map {
//   's0'   => { file: 'cart.spec.md', line: 5, column: 1, endLine: 12, endColumn: 20 },
//   's0.0' => { file: 'cart.spec.md', line: 6, column: 1, endLine: 12, endColumn: 20 },
//   's0.0.r0' => { file: 'cart.spec.md', line: 10, column: 4, endLine: 10, endColumn: 20 },
//   's1'   => { file: 'cart.spec.md', line: 14, column: 1, endLine: 16, endColumn: 33 },
//   's1.0' => { file: 'cart.spec.md', line: 15, column: 1, endLine: 15, endColumn: 43 },
//   's1.1' => { file: 'cart.spec.md', line: 16, column: 1, endLine: 16, endColumn: 33 },
// }

const result = checkFeature(ast);
// result → {
//   ok: false,
//   diagnostics: [
//     { nodeId: 's0.0.r0', severity: 'error', message: 'loop table products: row 1 has 2 cells, header has 1' },
//     { nodeId: 's1.0', severity: 'error', message: '{product} has no value in this scope' },
//   ]
// }

for (const d of result.diagnostics) {
  const where = locations.get(d.nodeId);
  console.error(`${where.file}:${where.line}`, d.message);
}
// cart.spec.md:10 loop table products: row 1 has 2 cells, header has 1
// cart.spec.md:15 {product} has no value in this scope
```

## Future possibilities

- A linter.
