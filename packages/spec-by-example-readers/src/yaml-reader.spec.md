# The YAML reader gives the AST that the same spec gives in Markdown

A spec written in YAML and the same spec written in Markdown give the same AST with the same rules, `defaultSpecRules()`. A line that no rule recognizes goes to `unrecognized` with its line number and text in the YAML file, and YAML reports a line it cannot read there too.

The examples parse each YAML spec and its Markdown version. The draft misspells the table key as `lop`, starts a step with `{shipping}` without quotes, and ends with a scenario that has no steps.

## Scenarios

### A scenario with a loop table

* the developer parses the YAML spec "free-shipping.spec.yaml" and its Markdown version "free-shipping.spec.md"
* both give the same AST

### Concepts, and steps with literals

* the developer parses the YAML spec "refunds.spec.yaml" and its Markdown version "refunds.spec.md"
* both give the same AST

### Several description paragraphs, concepts and scenarios

* the developer parses the YAML spec "shipping-rates.spec.yaml" and its Markdown version "shipping-rates.spec.md"
* both give the same AST

### Steps at once, nested steps, a Data table and a step that starts with a variable

* the developer parses the YAML spec "steps-and-tables.spec.yaml" and its Markdown version "steps-and-tables.spec.md"
* both give the same AST

### A spec with no scenarios

* the developer parses the YAML spec "no-scenarios.spec.yaml" and its Markdown version "no-scenarios.spec.md"
* both give the same AST

### An empty text

* the developer parses an empty text in both formats
* both give the same AST

### The rules do not recognize some lines

* the developer parses the YAML spec "free-shipping-draft.spec.yaml" and its Markdown version "free-shipping-draft.spec.md"
* line "6" is unrecognized: "    lop:"
* line "7" is unrecognized: "      name: orders"
* line "8" is unrecognized: "      columns: [total, shipping]"
* line "9" is unrecognized: "      rows:"
* line "10" is unrecognized: "        - [49.99, 5]"
* line "11" is unrecognized: "        - [50, 0]"
* line "14" is unrecognized: "      - {shipping} dollars is the shipping cost"
* line "16" is unrecognized: "  Shipping cost of an empty order:"
* no other line is unrecognized
* apart from the unrecognized lines, both give the same AST

### A step with no text is reported

A step with no text is no step, as `2.` alone in Markdown, so its line is reported.

* the developer parses the YAML spec "free-shipping-empty-steps.spec.yaml" and its Markdown version "free-shipping.spec.md"
* line "15" is unrecognized: "      - # the customer pays"
* line "16" is unrecognized: "      - ''"
* no other line is unrecognized
* apart from the unrecognized lines, both give the same AST

### A description paragraph with no text is reported

* the developer parses the YAML spec "free-shipping-empty-paragraph.spec.yaml" and its Markdown version "free-shipping.spec.md"
* line "4" is unrecognized: "  - ''"
* no other line is unrecognized
* apart from the unrecognized lines, both give the same AST

### Lines after a line YAML cannot read keep their numbers

YAML reads `*     - the customer pays` and the line after it as one broken token, so line numbers are counted in the text itself.

* the developer parses the YAML spec "free-shipping-broken-alias.spec.yaml" and its Markdown version "free-shipping.spec.md"
* line "13" is unrecognized: "      - draft:"
* line "14" is unrecognized: "       *     - the customer pays"
* line "15" is unrecognized: "            - by card"
* no other line is unrecognized
* apart from the unrecognized lines, both give the same AST
