# @computerwwwizards/spec-by-example-readers

Readers that turn the text of a spec into the nodes that `@computerwwwizards/spec-by-example-parser` reads. Each reader has its own entry, and its library is an optional peer dependency: install `markdown-it` for the markdown-it reader, `pandoc-wasm` and `@bjorn3/browser_wasi_shim` for the Pandoc reader, or `@cucumber/gherkin` for the Gherkin reader.

## markdown-it

```ts
import { createSpecParser, defaultSpecRules } from '@computerwwwizards/spec-by-example-parser';
import { createMarkdownItReader } from '@computerwwwizards/spec-by-example-readers/markdown-it';

const specRules = defaultSpecRules();
const read = createMarkdownItReader();
const parseSpec = createSpecParser({ rules: specRules, read });

const ast = parseSpec(specText);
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

## License information

MIT © computerwwwizards
