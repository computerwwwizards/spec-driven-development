# The Gauge reader gives the AST that the same spec gives in Markdown

A spec written in Gauge and the same spec written in Markdown give the same AST with the same rules, `defaultSpecRules()`. Gauge writes each scenario as a `##` heading, its steps as a `*` list that runs in order, and a variable as `<name>`. A table before the first scenario loops every scenario. A line that no rule recognizes goes to `unrecognized` with its line number and text in the Gauge file.

Gauge keeps concepts in their own files, so a Gauge spec has none: its AST equals the Markdown one without the concepts. Gauge has no steps at once and no nested steps.

The draft misspells the caption of the loop table as `Lop`, writes a step with `-` instead of `*`, and ends with a scenario that has no steps.

## Scenarios

### A scenario with a loop table

* the developer parses the Gauge spec "free-shipping.spec" and its Markdown version "free-shipping.spec.md"
* both give the same AST

### Steps with literals, without the concepts

* the developer parses the Gauge spec "refunds.spec" and its Markdown version "refunds.spec.md"
* both give the same AST apart from the concepts

### Several description paragraphs and scenarios, without the concepts

* the developer parses the Gauge spec "shipping-rates.spec" and its Markdown version "shipping-rates.spec.md"
* both give the same AST apart from the concepts

### A table for every scenario, a table under a step, a step that starts with a variable and literal braces

* the developer parses the Gauge spec "step-tables.spec" and its Markdown version "step-tables.spec.md"
* both give the same AST

### A spec with no scenarios

* the developer parses the Gauge spec "no-scenarios.spec" and its Markdown version "no-scenarios.spec.md"
* both give the same AST

### An empty text

* the developer parses an empty text in both formats
* both give the same AST

### The rules do not recognize some lines

* the developer parses the Gauge spec "free-shipping-draft.spec" and its Markdown version "free-shipping-draft.spec.md"
* line "7" is unrecognized: "| total | shipping |"
* line "8" is unrecognized: "| ----- | -------- |"
* line "9" is unrecognized: "| 49.99 | 5        |"
* line "10" is unrecognized: "| 50    | 0        |"
* line "12" is unrecognized: ": Lop: orders"
* line "15" is unrecognized: "- the shipping cost is <shipping> dollars"
* line "17" is unrecognized: "## Shipping cost of an empty order"
* no other line is unrecognized
* apart from the unrecognized lines, both give the same AST

### Tags, context steps and teardown steps have no place in the AST

* the developer parses the Gauge spec "free-shipping-gauge-extras.spec" and its Markdown version "free-shipping.spec.md"
* line "5" is unrecognized: "Tags: shipping, checkout"
* line "7" is unrecognized: "* the customer signs in"
* line "21" is unrecognized: "___"
* line "23" is unrecognized: "* the customer signs out"
* no other line is unrecognized
* apart from the unrecognized lines, both give the same AST
