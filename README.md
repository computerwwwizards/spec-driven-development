# spec-driven-development

**Write your specs in Markdown. Run them as tests.**

`spec-driven-development` is a small toolkit for keeping specifications and tests in one place. Write a feature spec as an ordinary Markdown document that anyone on the team can read. Then bind each step of that spec to code, so the document runs as the test suite.

## Why

Specs, docs and tests tend to drift apart. A requirements document says one thing, the tests check something slightly different, and nobody notices until a bug ships.

This project treats the **Markdown spec as the single source of truth**:

- **Readable by everyone.** A spec is plain Markdown: a description, a `## Scenarios` section, and bullet-point steps. It renders on GitHub, in your docs site, or in Storybook. No special syntax to learn.
- **Executable.** Every step is matched against a handler you register in code. If a step has no handler, or the behavior changes, the run fails and the spec stops being "just documentation".
- **Expressive tests.** Handlers can use the Screenplay Pattern (actors performing tasks and asking questions), so test code reads as user intent rather than DOM plumbing.

If you know BDD tools like Cucumber/Gherkin, the idea is similar. The difference is that the spec is plain Markdown, not a separate `.feature` language.

## How it works

```mermaid
flowchart LR
  A["spec.md<br/>(Scenarios + steps)"] --> B["spec-glue<br/>createFeature()"]
  C["Step bindings<br/>(pattern → handler)"] --> B
  B --> D["scenario.run()"]
  D --> E["Handlers<br/>(e.g. screenplay-storybook Actors)"]
  E --> F["System under test<br/>(Storybook story, app, …)"]
```

**1. Write the spec** (`spec.md`):

```md
# Cipher Module Specification

The Cipher component encrypts text with a Caesar cipher (shift of 3).

## Scenarios

### Text Encryption via Shift Execution Trigger

* Type the message "Hello World!" into the text field box
* Click the action button element with the name label "Cipher"
* Verify that the output element container "#result" displays the encrypted text value "Khoor Zruog!"
```

**2. Bind the steps and run them** (for example, inside a Storybook `play` function):

```ts
import createFeature from '@computerwwwizards/spec-glue';
import {
  Actor, BrowseWithStorybook, PageElement, By,
  Enter, Click, Ensure, Text, isEqualTo,
} from '@computerwwwizards/screenplay-storybook';
import markdown from './spec.md?raw';

const feature = createFeature(markdown);

export const play = async ({ canvas, userEvent, canvasElement }) => {
  const actor = Actor.named('James').whoCan(
    BrowseWithStorybook.using({ userEvent, canvas, canvasElement })
  );
  const textarea = PageElement.located(By.role('textbox'));

  const scenario = feature.Scenario('Text Encryption via Shift Execution Trigger', (Step) => {
    Step('Type the message {message} into the text field box', ({ message }) =>
      actor.attemptsTo(Enter.theValue(message).into(textarea)));

    Step('Click the action button element with the name label {label}', ({ label }) =>
      actor.attemptsTo(Click.on(PageElement.located(By.role('button', { name: label })))));

    Step('Verify that the output element container {id} displays the encrypted text value {value}', ({ id, value }) =>
      actor.attemptsTo(Ensure.that(Text.of(PageElement.located(By.css(id))), isEqualTo(value))));
  });

  await scenario.run();
};
```

`{placeholders}` in step patterns are pulled out of the Markdown text and passed to the handler. Each scenario gets its own isolated `store`, so steps can share state within a run.

## Packages

| Package | Description |
|---|---|
| [`@computerwwwizards/spec-glue`](./packages/spec-glue) | Parses Markdown specs and binds `Step(pattern, handler)` implementations to them, with `{variable}` extraction and per-scenario state. |
| [`@computerwwwizards/screenplay-storybook`](./packages/screenplay-storybook) | A lightweight Screenplay Pattern DSL (`Actor`, `Ability`, `Question`, `Ensure`, `Click`, `Enter`, …) for Storybook interaction tests. |

The two packages are independent. `spec-glue` works with any test code, and `screenplay-storybook` works without Markdown specs. They are designed to work well together.

### Installation

```sh
npm install @computerwwwizards/spec-glue
npm install @computerwwwizards/screenplay-storybook storybook
```

See each package's README for the full API and troubleshooting.

## Example

[`examples/storybook-demo`](./examples/storybook-demo) is a complete Storybook project. A Caesar cipher component is specified in [`spec.md`](./examples/storybook-demo/spec.md) and tested by [`example.stories.ts`](./examples/storybook-demo/example.stories.ts). Each Markdown step appears as a named step in Storybook's interaction panel.

## Status & roadmap

> [!NOTE]
> This project is in early development (`0.x`). APIs may change between minor versions.

**Planned (experimental):** a format-agnostic **BDD Spec AST**. Specs written in Markdown, AsciiDoc, or other formats would be parsed into one shared tree that the rest of the toolchain uses. The draft definitions live in [`docs/specs`](./docs/specs):

- [`ast.tsp`](./docs/specs/ast.tsp): the AST shape, in TypeSpec.
- [`module-BddSpecAst.als`](./docs/specs/module-BddSpecAst.als): an Alloy model used to check the AST's invariants.

These are working drafts and are not implemented yet.

Further reading:

- [RFC 001: Scenario API](./packages/spec-glue/001.Scenario.rfc.md)
- [Glossary](./packages/spec-glue/Glossary.md)

## Contributing

Contributions are welcome! See [CONTRIBUTING.md](./CONTRIBUTING.md) for setup, workflow and release details.

## License

[MIT](./LICENSE) © computerwwwizards