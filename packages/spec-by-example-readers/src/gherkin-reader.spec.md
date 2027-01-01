# The Gherkin reader gives the AST that the same spec gives in Markdown

A spec written in Gherkin and the same spec written in Markdown give the same AST with the same rules, `defaultSpecRules()`. Gherkin has no concepts, so a Markdown spec with concepts gives the same AST apart from them. A line that no rule recognizes goes to `unrecognized` with its line number and text in the Gherkin file, and Gherkin reports a line it cannot read there too.

The examples parse each Gherkin spec and its Markdown version. The draft misspells `Examples:` as `Exmples:`, leaves the `*` out of a step, and ends with a scenario that has no steps.

## Scenarios

### A scenario with a loop table

* the developer parses the Gherkin spec "free-shipping.feature" and its Markdown version "free-shipping.spec.md"
* both give the same AST

### A step keeps its keyword

* the developer parses the Gherkin spec "step-keywords.feature" and its Markdown version "step-keywords.spec.md"
* both give the same AST

### Steps with literals, in a spec whose Markdown version has concepts

* the developer parses the Gherkin spec "refunds.feature" and its Markdown version "refunds.spec.md"
* apart from the concepts, both give the same AST

### Several description paragraphs and scenarios

* the developer parses the Gherkin spec "shipping-rates.feature" and its Markdown version "shipping-rates.spec.md"
* apart from the concepts, both give the same AST

### A spec with no scenarios

* the developer parses the Gherkin spec "no-scenarios.feature" and its Markdown version "no-scenarios.spec.md"
* both give the same AST

### An empty text

* the developer parses an empty text in both formats
* both give the same AST

### The rules do not recognize some lines

* the developer parses the Gherkin spec "free-shipping-draft.feature" and its Markdown version "free-shipping-draft.spec.md"
* line "7" is unrecognized: "    the shipping cost is <shipping> dollars"
* line "9" is unrecognized: "    Exmples: orders"
* line "10" is unrecognized: "      | total | shipping |"
* line "11" is unrecognized: "      | 49.99 | 5        |"
* line "12" is unrecognized: "      | 50    | 0        |"
* line "14" is unrecognized: "  Scenario: Shipping cost of an empty order"
* no other line is unrecognized
* apart from the unrecognized lines, both give the same AST

### A broken line before the description is reported, not the description

Gherkin blames `@free shipping` (a tag holds no space), so the reader leaves that line out.

* the developer parses the Gherkin spec "free-shipping-broken-tag.feature" and its Markdown version "free-shipping.spec.md"
* line "2" is unrecognized: "  @free shipping"
* no other line is unrecognized
* apart from the unrecognized lines, both give the same AST

### A step with no text is reported

A step with no text is no step, as `2.` alone in Markdown, so its line is reported.

* the developer parses the Gherkin spec "free-shipping-empty-step.feature" and its Markdown version "free-shipping.spec.md"
* line "8" is unrecognized: "    * "
* no other line is unrecognized
* apart from the unrecognized lines, both give the same AST
