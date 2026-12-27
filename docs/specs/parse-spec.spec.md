# parseSpec turns an acceptance criteria file into its AST

## Scenarios

### The client parses their acceptance criteria file successfully

| file                 | ast                    |
| -------------------- | ---------------------- |
| cart.spec.md         | cart.ast.json          |
| no-scenarios.spec.md | no-scenarios.ast.json  |

: Loop: cases

1. the client passes the file {file}
2. the client gets the expected AST {ast}

### The parser ignores what does not fit the format

| file                 | ast                    |
| -------------------- | ---------------------- |
| broken-row.spec.md   | broken-row.ast.json    |
| notes.spec.md        | notes.ast.json         |

: Loop: cases

1. the client passes the file {file}
2. the client gets the expected AST {ast}
