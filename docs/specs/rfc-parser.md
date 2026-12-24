# Parser: de spec a IR

- Feature Name: `criterios-de-aceptacion-parser`
- Start Date: 2026-12-24
- RFC PR:
- Issue:

## Motivation

1. Proporcionar información estructurada para depurar y validar antes de ejecutar (AOT).
2. Proporcionar información estructurada para otras herramientas en el futuro.

## Guide-level explanation

### Usage example

`carrito.spec.md`

```md
# Carrito

## Scenarios

### Agregar productos al carrito
1. el carrito está vacío
2. el cliente agrega "polo" al carrito
3. el cliente agrega "pantalón" al carrito
4. el carrito tiene "polo" y "pantalón"
```

```ts
import spec from './carrito.spec.md?raw';
import { parseMarkdown, validate } from '@computerwwwizards/bdd-parsers';
import createFeature from '@computerwwwizards/spec-glue';

const { ast, locations, syntaxErrors } = parseMarkdown(spec, { file: 'carrito.spec.md' });
// ast → {
//   title: 'Carrito',
//   concepts: [],
//   scenarios: [
//     {
//       id: 's0',
//       name: 'Agregar productos al carrito',
//       body: {
//         mode: 'sequential',
//         steps: [
//           { id: 's0.0', text: [{ kind: 'text', value: 'el carrito está vacío' }] },
//           { id: 's0.1', text: [
//             { kind: 'text', value: 'el cliente agrega ' },
//             { kind: 'literal', value: 'polo' },
//             { kind: 'text', value: ' al carrito' },
//           ] },
//           { id: 's0.2', text: [
//             { kind: 'text', value: 'el cliente agrega ' },
//             { kind: 'literal', value: 'pantalón' },
//             { kind: 'text', value: ' al carrito' },
//           ] },
//           { id: 's0.3', text: [
//             { kind: 'text', value: 'el carrito tiene ' },
//             { kind: 'literal', value: 'polo' },
//             { kind: 'text', value: ' y ' },
//             { kind: 'literal', value: 'pantalón' },
//           ] },
//         ],
//       },
//     },
//   ],
// }

// locations → Map {
//   's0'   => { file: 'carrito.spec.md', line: 5, column: 1, endLine: 9, endColumn: 40 },
//   's0.0' => { file: 'carrito.spec.md', line: 6, column: 1, endLine: 6, endColumn: 25 },
//   's0.1' => { file: 'carrito.spec.md', line: 7, column: 1, endLine: 7, endColumn: 39 },
//   's0.2' => { file: 'carrito.spec.md', line: 8, column: 1, endLine: 8, endColumn: 43 },
//   's0.3' => { file: 'carrito.spec.md', line: 9, column: 1, endLine: 9, endColumn: 40 },
// }

// syntaxErrors → []

const result = validate(ast);
// result → { ok: true, feature: Feature, diagnostics: [] }

createFeature(result.feature, (Scenario) => { /* ... */ }); // ✓ Feature cumple el Alloy
createFeature(ast, (Scenario) => { /* ... */ });            // ✗ error de tipos: UncheckedFeature
```

### Error example

`carrito.spec.md`

```md
# Carrito

## Scenarios

### Agregar productos al carrito
1. el cliente agrega {producto} al carrito

   | producto |
   |----------|
   | polo     | 30 |

   : Loop: productos

### Vaciar el carrito
1. el cliente agrega {producto} al carrito
2. el cliente vacía el carrito
```

```ts
const { ast, locations, syntaxErrors } = parseMarkdown(spec, { file: 'carrito.spec.md' });
// syntaxErrors → [
//   { line: 10, column: 4, message: 'fila con 2 celdas en una tabla de 1 columna' }
// ]

// ast → {
//   title: 'Carrito',
//   concepts: [],
//   scenarios: [
//     // "Agregar productos al carrito" no entra: tiene la fila rota
//     {
//       id: 's1',
//       name: 'Vaciar el carrito',
//       body: {
//         mode: 'sequential',
//         steps: [
//           { id: 's1.0', text: [
//             { kind: 'text', value: 'el cliente agrega ' },
//             { kind: 'var', name: 'producto' },
//             { kind: 'text', value: ' al carrito' },
//           ] },
//           { id: 's1.1', text: [{ kind: 'text', value: 'el cliente vacía el carrito' }] },
//         ],
//       },
//     },
//   ],
// }

// locations → Map {
//   's1'   => { file: 'carrito.spec.md', line: 14, column: 1, endLine: 16, endColumn: 31 },
//   's1.0' => { file: 'carrito.spec.md', line: 15, column: 1, endLine: 15, endColumn: 43 },
//   's1.1' => { file: 'carrito.spec.md', line: 16, column: 1, endLine: 16, endColumn: 31 },
// }

const result = validate(ast);
// result → {
//   ok: false,
//   diagnostics: [
//     { stepId: 's1.0', severity: 'error', message: '{producto} no tiene valor en este scope' }
//   ]
// }

const where = locations.get(result.diagnostics[0].stepId);
// where → { file: 'carrito.spec.md', line: 15, column: 1, endLine: 15, endColumn: 43 }

console.error(`${where.file}:${where.line}`, result.diagnostics[0].message);
// carrito.spec.md:15 {producto} no tiene valor en este scope
```

## Future possibilities

- Un linter.
