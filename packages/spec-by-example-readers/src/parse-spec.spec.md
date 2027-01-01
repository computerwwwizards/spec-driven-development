# parseSpec reads a spec to the end and lists the lines that no rule recognizes

`parseSpec` builds the AST from the lines that its rules recognize. It keeps each line that no rule recognizes in `unrecognized`, with the line number and the text, and goes on reading. When the rules recognize every line, `unrecognized` is empty.

The examples parse two versions of the same spec with the rules `title()`, `description()`, `scenario({ under: 'Scenarios' })`, `steps({ list: 'ordered', mode: 'sequential' })`, and `loop({ table: 'Loop' })`. The draft version misspells the table caption as `: Lop:`, so no rule recognizes the table either. It also numbers a step `2)` and ends with a scenario heading that has no steps.

## Scenarios

### The rules recognize every line

* the developer parses the spec "free-shipping.spec.md"
* the AST is "free-shipping.ast.json"

### The rules do not recognize some lines

* the developer parses the spec "free-shipping-draft.spec.md"
* line "9" is unrecognized: "| total | shipping |"
* line "10" is unrecognized: "| ----- | -------- |"
* line "11" is unrecognized: "| 49.99 | 5        |"
* line "12" is unrecognized: "| 50    | 0        |"
* line "14" is unrecognized: ": Lop: orders"
* line "17" is unrecognized: "2) the shipping cost is {shipping} dollars"
* line "19" is unrecognized: "### Shipping cost of an empty order"
* the AST is "free-shipping-draft.ast.json"
