Feature: Free shipping

  Orders of 50 dollars or more ship for free. Smaller orders pay 5 dollars for shipping.

  Scenario: An order of 50 dollars ships for free
    * the order total is "50" dollars
    * the shipping cost is "0" dollars

  Scenario: An order just under 50 dollars pays for shipping
    * the order total is "49.99" dollars
    * the shipping cost is "5" dollars
