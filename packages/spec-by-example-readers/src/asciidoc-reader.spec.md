# The AsciiDoc reader gives the AST that the same spec gives in Markdown

A spec written in AsciiDoc reads as the same spec written in Markdown, so `defaultSpecRules()` build the same AST from both. `=` names the spec, `==` and `===` open sections, a `.` list holds steps in order, a `*` list holds steps that run at once, `..` nests steps, and a table titled `.Loop: name` or `.Data: name` binds its rows. A table's first row is its header when a blank line follows it. `{name}` is a variable, and `\{name}` reads as it is written. A line that no rule recognizes is reported with its number in the AsciiDoc file.

The draft misspells the table title as `.Lop:`, so no rule recognizes the table. It writes the second step with `-`, which nests it as a list that holds no steps, and it ends with a scenario heading that has no steps.

## Scenarios

### The rules recognize every line

* the developer parses the AsciiDoc spec "free-shipping.spec.adoc"
* the AST is the one the Markdown spec "free-shipping.spec.md" gives

### A concept takes quoted literals

* the developer parses the AsciiDoc spec "refunds.spec.adoc"
* the AST is the one the Markdown spec "refunds.spec.md" gives

### Each scenario loops over its own table

* the developer parses the AsciiDoc spec "shipping-rates.spec.adoc"
* the AST is the one the Markdown spec "shipping-rates.spec.md" gives

### Steps run at once, nest, and bind Data and Loop tables

* the developer parses the AsciiDoc spec "order-lookup.spec.adoc"
* the AST is the one the Markdown spec "order-lookup.spec.md" gives

### A spec with no scenarios

* the developer parses the AsciiDoc spec "no-scenarios.spec.adoc"
* the AST is the one the Markdown spec "no-scenarios.spec.md" gives

### An empty text

* the developer parses the AsciiDoc spec "empty.spec.adoc"
* the AST is the one the Markdown spec "empty.spec.md" gives

### The rules do not recognize some lines

* the developer parses the AsciiDoc spec "free-shipping-draft.spec.adoc"
* line "9" is unrecognized: ".Lop: orders"
* line "10" is unrecognized: "|==="
* line "11" is unrecognized: "| total | shipping"
* line "13" is unrecognized: "| 49.99 | 5"
* line "14" is unrecognized: "| 50    | 0"
* line "15" is unrecognized: "|==="
* line "18" is unrecognized: "- the shipping cost is {shipping} dollars"
* line "20" is unrecognized: "=== Shipping cost of an empty order"
* no other line is unrecognized
* the rest of the AST is the one the Markdown spec "free-shipping-draft.spec.md" gives

### A row with more cells than the header is reported

* the developer parses the AsciiDoc spec "free-shipping-extra-cell.spec.adoc"
* line "14" is unrecognized: "| 50 | 0 | 1"
* no other line is unrecognized
* the rest of the AST is the one the Markdown spec "free-shipping-extra-cell.spec.md" gives

### A cell moved into the next row reports both rows

* the developer parses the AsciiDoc spec "free-shipping-moved-cell.spec.adoc"
* line "14" is unrecognized: "| 50 | 0 | 1"
* line "15" is unrecognized: "| 60 | 0"
* no other line is unrecognized
