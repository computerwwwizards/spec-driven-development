# @computerwwwizards/spec-by-example-readers

Readers that turn the text of a spec into the nodes that `@computerwwwizards/spec-by-example-parser` reads. Each reader has its own entry, and its library is an optional peer dependency: install `markdown-it` for the markdown-it and Gauge readers, or `pandoc-wasm` and `@bjorn3/browser_wasi_shim` for the Pandoc reader.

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

## Gauge

A Gauge spec writes each scenario as a `##` heading, its steps as a `*` list and a variable as `<name>`:

```ts
import { createGaugeReader } from '@computerwwwizards/spec-by-example-readers/gauge';

const read = createGaugeReader();
const parseSpec = createSpecParser({ rules: specRules, read });
```

## License information

MIT © computerwwwizards
