# spec-by-example-playground

Write a spec and watch `createSpecParser` turn it into the AST on every keystroke.

## Usage

- **Spec**: pick the format (Markdown, YAML, AsciiDoc, Gherkin, JSON or Gauge) and an example, or write your own. Line numbers in red are lines no rule reads. Changing the format rewrites your text in the new one; what that format cannot hold stays as a comment.
- **AST**: the tree the parser returns, with Copy JSON.

A link can open an example in a format directly: `?format=asciidoc&preset=refunds`.
