Feature: Refund method

  An item returned within 30 days of purchase is refunded to the card. An item returned later is refunded in store credit.

  # ## Concepts
  # ### a customer returns an item {days} days after buying it
  # 1. the customer buys an item
  # 2. the customer returns it {days} days later

  Scenario: Refund to the card on day 30
    * a customer returns an item "30" days after buying it
    * the refund goes to "the card"

  Scenario: Refund in store credit on day 31
    * a customer returns an item "31" days after buying it
    * the refund goes to "store credit"
