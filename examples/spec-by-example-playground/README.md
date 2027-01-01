# spec-by-example-playground

Write a spec and watch `createSpecParser` turn it into the AST on every keystroke.

The parser reads a spec with rules, and the rules are data: a section name, a table caption, a list style. The playground shows them as a form, so anyone can change what the parser reads without writing code, and see the effect at once.

## Usage

- **Rules**: each parser rule shows how many spec lines it reads. Rename a section or a caption, pick how steps are listed and whether they run in order or at once, remove a rule or add one. A rule that reads no lines points at a name the spec does not use.
- **Spec**: pick an example or write your own. Line numbers in red are lines no rule reads.
- **AST**: the tree the parser returns, with Copy JSON.
- **Report**: a separate module that reads the AST and the text and lists what is wrong: lines no rule reads, a spec without scenarios, and words to avoid. With Report open, the rules pane edits the report's own rules: the words, the message and the level. Pick a finding to see its lines.

A link can open an example or the report directly: `?preset=refunds&tab=report`.

```sh
pnpm example:playground
```
