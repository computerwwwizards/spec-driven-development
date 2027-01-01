# The JSON reader gives the AST that the same spec gives in Markdown

A spec written in JSON and the same spec written in Markdown give the same AST with the same rules, `defaultSpecRules()`. A line that no rule recognizes goes to `unrecognized` with its line number and text in the JSON file, and JSON reports a line it cannot read there too. A line that holds only brackets and commas belongs to the part it opens or closes, so it is reported only when that part is.

The examples parse each JSON spec and its Markdown version. The draft misspells the table key as `lop`, writes a step in single quotes, and ends with a scenario that has no steps.

## Scenarios

### A scenario with a loop table

* the developer parses the JSON spec "free-shipping.spec.json" and its Markdown version "free-shipping.spec.md"
* both give the same AST

### Concepts, and steps with literals

* the developer parses the JSON spec "refunds.spec.json" and its Markdown version "refunds.spec.md"
* both give the same AST

### Several description paragraphs, concepts and scenarios

* the developer parses the JSON spec "shipping-rates.spec.json" and its Markdown version "shipping-rates.spec.md"
* both give the same AST

### Steps at once, nested steps, a Data table and a step that starts with a variable

* the developer parses the JSON spec "steps-and-tables.spec.json" and its Markdown version "steps-and-tables.spec.md"
* both give the same AST

### A spec with no scenarios

* the developer parses the JSON spec "no-scenarios.spec.json" and its Markdown version "no-scenarios.spec.md"
* both give the same AST

### An empty text

* the developer parses an empty text in both formats
* both give the same AST

### The rules do not recognize some lines

* the developer parses the JSON spec "free-shipping-draft.spec.json" and its Markdown version "free-shipping-draft.spec.md"
* line "6" is unrecognized: "      "lop": {"
* line "7" is unrecognized: "        "name": "orders","
* line "8" is unrecognized: "        "columns": ["total", "shipping"],"
* line "9" is unrecognized: "        "rows": ["
* line "10" is unrecognized: "          [49.99, 5],"
* line "11" is unrecognized: "          [50, 0]"
* line "12" is unrecognized: "        ]"
* line "13" is unrecognized: "      },"
* line "16" is unrecognized: "        'the shipping cost is {shipping} dollars'"
* line "19" is unrecognized: "    "Shipping cost of an empty order": {}"
* no other line is unrecognized
* apart from the unrecognized lines, both give the same AST

### A step with no text is reported

A step with no text is no step, as `2.` alone in Markdown, so its line is reported.

* the developer parses the JSON spec "free-shipping-empty-step.spec.json" and its Markdown version "free-shipping.spec.md"
* line "17" is unrecognized: "        """
* no other line is unrecognized
* apart from the unrecognized lines, both give the same AST

### A description paragraph with no text is reported

* the developer parses the JSON spec "free-shipping-empty-paragraph.spec.json" and its Markdown version "free-shipping.spec.md"
* line "5" is unrecognized: "    """
* no other line is unrecognized
* apart from the unrecognized lines, both give the same AST
