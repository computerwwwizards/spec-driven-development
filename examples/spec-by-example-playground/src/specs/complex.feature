Feature: Last lamps in stock

  The store never sells more lamps than it has. When two customers pay at the same time, the orders beyond the stock are rejected.

  # ## Concepts
  # ### {customer} buys a lamp
  # 1. {customer} adds a lamp to the cart
  # 2. {customer} pays for the cart

  Scenario Outline: Two customers buy at the same time
    * the store has <stock> lamps
    * both customers buy at once
      # * "Ana" buys a lamp
      # * "Luis" buys a lamp
    * <confirmed> orders are confirmed

    Examples: stocks
      | stock | confirmed |
      | 0     | 0         |
      | 1     | 1         |
      | 2     | 2         |
