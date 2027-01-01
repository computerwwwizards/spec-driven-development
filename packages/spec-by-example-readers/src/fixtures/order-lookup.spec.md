# Order lookup

A customer finds an order by its id. The search shows each match.

## Concepts

### the customer has the order {id}

* the store keeps the order {id}
* the customer is signed in

## Scenarios

### Finding an order by its id

| id | total |
| -- | ----- |
| A1 | 10    |

: Data: orders

1. the customer has the order "A1"
2. the customer searches for the order
   1. the customer opens the search
   2. the customer types \{id} as it is written
3. the search shows the order {id}

   | id |
   | -- |
   | A1 |
   | A2 |

   : Loop: matches
