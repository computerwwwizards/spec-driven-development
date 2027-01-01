# Parser: from spec to AST

- Feature Name: `spec-by-example-parser`
- Start Date: 2026-12-24
- RFC PR:
- Issue:

## Motivations

1. Translate specs written as Specification by Example into the [AST](../../../docs/specs/ast.tsp), so they can be bound to an executable process without committing early to a tool such as a test runner.

## Usage examples

### 1. Simple sync example

`free-shipping.spec.md`

```md
# Free shipping

Orders of 50 dollars or more ship for free. Smaller orders pay 5 dollars for shipping.

## Scenarios

### Shipping cost by order total

| total | shipping |
| ----- | -------- |
| 49.99 | 5        |
| 50    | 0        |

: Loop: orders

1. the order total is {total} dollars
2. the shipping cost is {shipping} dollars
```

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
import { read } from './read-spec';

const specRules = [
  title(),
  description(),
  scenario({ under: 'Scenarios' }),
  steps({ list: 'ordered', mode: 'sequential' }),
  loop({ table: 'Loop' }),
];
const parseSpec = createSpecParser({ rules: specRules, read });

const ast = parseSpec(specText);
// ast → {
//   title: 'Free shipping',
//   description: 'Orders of 50 dollars or more ship for free. Smaller orders pay 5 dollars for shipping.',
//   concepts: [],
//   scenarios: [
//     {
//       name: 'Shipping cost by order total',
//       bindings: {
//         loop: {
//           name: 'orders',
//           columns: ['total', 'shipping'],
//           rows: [['49.99', '5'], ['50', '0']],
//         },
//       },
//       body: {
//         mode: 'sequential',
//         steps: [
//           { text: [
//             { kind: 'text', value: 'the order total is ' },
//             { kind: 'var', name: 'total' },
//             { kind: 'text', value: ' dollars' },
//           ] },
//           { text: [
//             { kind: 'text', value: 'the shipping cost is ' },
//             { kind: 'var', name: 'shipping' },
//             { kind: 'text', value: ' dollars' },
//           ] },
//         ],
//       },
//     },
//   ],
//   unrecognized: [],
// }
```

### 2. Complex example using streams

`refunds.spec.md`

```md
# Refund method

An item returned within 30 days of purchase is refunded to the card. An item returned later is refunded in store credit.

## Concepts

### a customer returns an item {days} days after buying it

1. the customer buys an item
2. the customer returns it {days} days later

## Scenarios

### Refund to the card on day 30

1. a customer returns an item "30" days after buying it
2. the refund goes to "the card"

### Refund in store credit on day 31

1. a customer returns an item "31" days after buying it
2. the refund goes to "store credit"
```

```ts
import {
  concept,
  createSpecParser,
  description,
  scenario,
  steps,
  title,
  toStream,
} from '@computerwwwizards/spec-by-example-parser';
import { read } from './read-spec';
import { run } from './runner';

const specRules = [
  title(),
  description(),
  concept({ under: 'Concepts' }),
  scenario({ under: 'Scenarios' }),
  steps({ list: 'ordered', mode: 'sequential' }),
];
const parseSpec = createSpecParser({ rules: specRules, read });
const parseStream = toStream(parseSpec);

const response = await fetch('/refunds.spec.md');
const textDecoder = new TextDecoderStream();
const specStream = response.body!.pipeThrough(textDecoder);
const astChunks = parseStream(specStream);

for await (const { concepts, scenarios } of astChunks) {
  for (const each of scenarios) await run(each, concepts);
}
```

### 3. Debug example

`free-shipping-draft.spec.md`

```md
# Free shipping

Orders of 50 dollars or more ship for free. Smaller orders pay 5 dollars for shipping.

## Scenarios

### Shipping cost by order total

| total | shipping |
| ----- | -------- |
| 49.99 | 5        |
| 50    | 0        |

: Lop: orders

1. the order total is {total} dollars
2) the shipping cost is {shipping} dollars

### Shipping cost of an empty order
```

```ts
import specText from './free-shipping-draft.spec.md?raw';
import {
  createProblemReporter,
  createSpecParser,
  description,
  loop,
  scenario,
  steps,
  title,
} from '@computerwwwizards/spec-by-example-parser';
import { read } from './read-spec';

const specRules = [
  title(),
  description(),
  scenario({ under: 'Scenarios' }),
  steps({ list: 'ordered', mode: 'sequential' }),
  loop({ table: 'Loop' }),
];
const parseSpec = createSpecParser({ rules: specRules, read });
const reportProblems = createProblemReporter(parseSpec);

const report = reportProblems(specText);
console.log(report);
// 4 problems
//
// line 9: no rule recognizes this
//    9 | | total | shipping |
//   10 | | ----- | -------- |
//   11 | | 49.99 | 5        |
//   12 | | 50    | 0        |
//
// line 14: no rule recognizes this
//   14 | : Lop: orders
//
// line 17: no rule recognizes this
//   17 | 2) the shipping cost is {shipping} dollars
//
// line 19: no rule recognizes this
//   19 | ### Shipping cost of an empty order
```

## Rationale and alternatives

### Inject the reader

The parser receives the reader in `read` and has no reader of its own. To read YAML only that changes, and the rules stay the same:

```ts
const parseSpec = createSpecParser({ rules: specRules, read });
const parseYaml = createSpecParser({ rules: specRules, read: readYaml });
```

The reader knows how each thing is written. The title is `# Free shipping` in a `.spec.md` and `feature: Free shipping` in a YAML, and the rule `title()` works for both.

The readers live in `@computerwwwizards/spec-by-example-readers`, one entry per reader. The library behind each reader is an optional peer dependency, so a project installs only the library of the reader it imports, and the parser has no dependencies.

- **Discarded:** one parser per format, because it would repeat the same rules.
- **Discarded:** a default reader inside the parser, because every project would install its library, even a project that reads with another reader.
- **Cost:** each new format needs its reader, and each project picks a reader, even for a `.spec.md`.

### Inject the rules

Each project passes its list of rules. One that writes `## Escenarios` changes only one:

```ts
const specRules = [
  title(),
  scenario({ under: 'Escenarios' }),
  steps({ list: 'ordered', mode: 'sequential' }),
];
```

- **Discarded:** rules fixed inside the parser, because each difference like this one would add an option to it.
- **Cost:** each project maintains its list. If the rules of the package are enough, it passes `defaultSpecRules()`.

### Keep the unrecognized lines

The parser keeps in `unrecognized` each line that no rule recognizes, and goes on reading. With the spec of example 3:

```ts
const ast = parseSpec(specText);

ast.unrecognized;
// [..., { line: 14, text: ': Lop: orders' }, ...]
```

- **Discarded:** throwing an error, because that spec has 4 problems and we would only see the first one.
- **Cost:** you have to check `unrecognized` before running a spec.

### Split the stream with a callback

The callback `splitWhen` defines what each chunk brings. It receives the AST from before and the one from now, and returns `true` when it is time to split. This one splits at each step:

```ts
const countSteps = ({ scenarios }: SpecAst) =>
  scenarios.flatMap(({ body }) => body.steps).length;

const parseByStep = toStream(parseSpec, {
  splitWhen: (before, now) => countSteps(now) > countSteps(before),
});
```

Another callback can split by line, by node or by scenario. Each chunk brings only what is new, plus the concepts already read. Without `splitWhen`, it splits when another concept or another scenario starts, as in example 2.

- **Discarded:** a split fixed in the parser, because a runner may want complete scenarios and a screen, each step.
- **Cost:** a chunk can bring half a scenario, and one with an unrecognized line comes out at the end.

### Add `description` and `loop.name` to `ast.tsp`

Both fields describe the spec, so they go in [`ast.tsp`](../../../docs/specs/ast.tsp):

```tsp
model Feature {
  description?: string;
  // ...
}

model LoopTable {
  name?: Identifier;
  // ...
}
```

`unrecognized` describes the file, so it stays in the type that `parseSpec` returns:

```ts
type SpecAst = Feature & {
  unrecognized: { line: number; text: string }[];
};
```

- **Discarded:** putting `unrecognized` in `ast.tsp`, because an AST written by hand has no unrecognized lines.
- **Cost:** the fields of the AST are in two places.
