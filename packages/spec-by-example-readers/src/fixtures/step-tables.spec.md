# Checkout

## Scenarios

| coupon |
| ------ |
| none   |
| SAVE10 |

: Loop: coupons

### Paying by card

1. the customer pays with "visa"

   | card | result |
   | ---- | ------ |
   | visa | paid   |

   : Data: cards

2. the order is "paid"

### The total comes first

1. {total} dollars is the order total
2. the receipt reads \{total}
