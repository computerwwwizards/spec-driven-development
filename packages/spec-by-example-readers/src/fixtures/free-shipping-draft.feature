Feature: Free shipping

  Orders of 50 dollars or more ship for free. Smaller orders pay 5 dollars for shipping.

  Scenario Outline: Shipping cost by order total
    * the order total is <total> dollars
    the shipping cost is <shipping> dollars

    Exmples: orders
      | total | shipping |
      | 49.99 | 5        |
      | 50    | 0        |

  Scenario: Shipping cost of an empty order
