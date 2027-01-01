# Free shipping

## Scenarios

### Shipping cost by order total

| total | shipping |
| ----- | -------- |
| 50    | 0        |

: Loop: orders

1. Given the order total is {total} dollars
2. When the customer checks out
3. Then the shipping cost is {shipping} dollars
4. And the order ships
5. But the receipt shows "no discount"
