Feature: Free shipping

  Scenario Outline: Shipping cost by order total
    Given the order total is <total> dollars
    When the customer checks out
    Then the shipping cost is <shipping> dollars
    And the order ships
    But the receipt shows "no discount"

    Examples: orders
      | total | shipping |
      | 50    | 0        |
