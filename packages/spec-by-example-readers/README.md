# @computerwwwizards/spec-by-example-readers

Readers that turn the text of a spec into the nodes that `@computerwwwizards/spec-by-example-parser` reads. Each reader has its own entry, and its library is an optional peer dependency: install `markdown-it` for the markdown-it and Gauge readers, `yaml` for the YAML reader, `@asciidoctor/core` for the AsciiDoc reader, `@cucumber/gherkin` for the Gherkin reader, `jsonc-parser` for the JSON reader, or `pandoc-wasm` and `@bjorn3/browser_wasi_shim` for the Pandoc reader.

## markdown-it

```ts
import { createSpecParser, defaultSpecRules } from '@computerwwwizards/spec-by-example-parser';
import { createMarkdownItReader } from '@computerwwwizards/spec-by-example-readers/markdown-it';

const specRules = defaultSpecRules();
const read = createMarkdownItReader();
const parseSpec = createSpecParser({ rules: specRules, read });

const ast = parseSpec(specText);
```

## AsciiDoc

```ts
import { createAsciidocReader } from '@computerwwwizards/spec-by-example-readers/asciidoc';

const read = createAsciidocReader();
const parseSpec = createSpecParser({ rules: specRules, read });
```

The same spec in AsciiDoc:

```adoc
= Free shipping

Orders of 50 dollars or more ship for free.

== Scenarios

=== Shipping cost by order total

.Loop: orders
|===
| total | shipping

| 49.99 | 5
| 50    | 0
|===

. the order total is {total} dollars
. the shipping cost is {shipping} dollars
```

## Pandoc

In Node, the reader takes `pandoc.wasm` from the installed `pandoc-wasm`:

```ts
import { createNodePandocReader } from '@computerwwwizards/spec-by-example-readers/pandoc/node';

const read = createNodePandocReader();
const parseSpec = createSpecParser({ rules: specRules, read });
```

Anywhere else, pass the compiled module. In a Cloudflare Worker it is an import:

```ts
import pandocWasm from 'pandoc-wasm/pandoc.wasm';
import { createPandocReader } from '@computerwwwizards/spec-by-example-readers/pandoc';

const read = createPandocReader({ pandocWasm });
const parseSpec = createSpecParser({ rules: specRules, read });
```

In a browser, compile it in a Web Worker, because the module is 62 MB:

```ts
const response = fetch(pandocWasmUrl);
const pandocWasm = await WebAssembly.compileStreaming(response);
const read = createPandocReader({ pandocWasm });
```

## YAML

The same rules read a spec written in YAML:

```ts
import { createYamlReader } from '@computerwwwizards/spec-by-example-readers/yaml';

const read = createYamlReader();
const parseSpec = createSpecParser({ rules: specRules, read });
```

```yaml
title: Free shipping
description: Orders of 50 dollars or more ship for free. Smaller orders pay 5 dollars for shipping.

scenarios:
  Shipping cost by order total:
    loop:
      name: orders
      columns: [total, shipping]
      rows:
        - [49.99, 5]
        - [50, 0]
    steps:
      - the order total is {total} dollars
      - the shipping cost is {shipping} dollars
```

`steps at once` holds steps that run at the same time, and a step that holds its own steps is a key:

```yaml
    steps:
      - the customer fills the cart:
          steps at once:
            - the customer adds a book
            - the customer adds a pen
      - '"Ana" pays'
```

A step that starts with `{` or `"`, or holds `: `, goes in single quotes.

## Gherkin

The same rules read a spec written in Gherkin:

```ts
import { createGherkinReader } from '@computerwwwizards/spec-by-example-readers/gherkin';

const read = createGherkinReader();
const parseSpec = createSpecParser({ rules: specRules, read });
```

```gherkin
Feature: Free shipping

  Orders of 50 dollars or more ship for free. Smaller orders pay 5 dollars for shipping.

  Scenario Outline: Shipping cost by order total
    * the order total is <total> dollars
    * the shipping cost is <shipping> dollars

    Examples: orders
      | total | shipping |
      | 49.99 | 5        |
      | 50    | 0        |
```

`Examples: orders` is the loop table `orders`. A step written with `Given`, `When`, `Then`, `And` or `But` keeps that word in its text.

## JSON

The same rules read a spec written in JSON:

```ts
import { createJsonReader } from '@computerwwwizards/spec-by-example-readers/json';

const read = createJsonReader();
const parseSpec = createSpecParser({ rules: specRules, read });
```

```json
{
  "title": "Free shipping",
  "description": "Orders of 50 dollars or more ship for free. Smaller orders pay 5 dollars for shipping.",
  "scenarios": {
    "Shipping cost by order total": {
      "loop": {
        "name": "orders",
        "columns": ["total", "shipping"],
        "rows": [
          [49.99, 5],
          [50, 0]
        ]
      },
      "steps": [
        "the order total is {total} dollars",
        "the shipping cost is {shipping} dollars"
      ]
    }
  }
}
```

`steps at once` holds steps that run at the same time, and a step that holds its own steps is a key:

```json
"steps": [
  {
    "the customer fills the cart": {
      "steps at once": ["the customer adds a book", "the customer adds a pen"]
    }
  },
  "\"Ana\" pays"
]
```

## Gauge

A Gauge spec writes each scenario as a `##` heading, its steps as a `*` list and a variable as `<name>`:

```ts
import { createGaugeReader } from '@computerwwwizards/spec-by-example-readers/gauge';

const read = createGaugeReader();
const parseSpec = createSpecParser({ rules: specRules, read });
```

## License information

MIT © computerwwwizards
