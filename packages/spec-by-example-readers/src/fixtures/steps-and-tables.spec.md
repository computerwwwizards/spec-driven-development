# Checkout

## Scenarios

### Paying by card

| card | result |
| ---- | ------ |
| visa | paid   |

: Data: cards

1. the customer fills the cart
   * the customer adds a book
   * the customer adds a pen
2. the customer pays with "visa"
   1. the bank approves {card}
3. the order is "paid"

### Two customers check out at once

* "Ana" checks out
* "Luis" checks out

### The total comes first

1. {total} dollars is the order total
