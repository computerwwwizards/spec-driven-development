Feature: Shipping rates

  Standard shipping costs 5.00. An order whose subtotal is 50.00 or more ships standard for free. The subtotal is what the customer pays for the items after discount codes, before shipping.

  A parcel heavier than 20 kg pays 0.50 for each started kilogram over 20 kg, on every service, free shipping included.

  Express shipping costs 12.00 and is never free. Express takes parcels up to 30 kg and does not deliver to a PO box.

  An address in a remote area pays 8.00 more on every service, and an order sent there never ships for free.

  A member ships standard for free at any subtotal. The remote area and weight charges still apply to a member.

  An item whose longest side is more than 120 cm goes by freight for a flat 40.00, and the whole order goes with it.

  An order that holds only gift cards is sent by email for free.

  An order placed by 14:00 on a working day leaves the warehouse that day. An order placed later leaves on the next working day.

  # ## Concepts
  # ### a guest orders {subtotal} of items weighing {weight} kg
  # 1. the customer checks out as a guest
  # 2. the items in the cart cost {subtotal} after discount codes
  # 3. the parcel weighs {weight} kg
  # ### a member orders {subtotal} of items weighing {weight} kg
  # 1. the customer checks out as a member
  # 2. the items in the cart cost {subtotal} after discount codes
  # 3. the parcel weighs {weight} kg
  # ### the order ships by {service} to {address}
  # 1. the customer chooses {service} shipping
  # 2. the delivery address is {address}
  # ### the shipping cost is {cost}
  # 1. the order summary charges {cost} for shipping
  # ### the order is placed on {day} at {time}
  # 1. the order is confirmed on {day} at {time}, warehouse time

  Scenario Outline: Standard shipping is free from a subtotal of 50.00
    * a guest orders <subtotal> of items weighing "2" kg
    * the order ships by "standard" to "a mainland street address"
    * the shipping cost is <cost>

    Examples: subtotals
      | subtotal | cost |
      | 0.01     | 5.00 |
      | 49.99    | 5.00 |
      | 50.00    | 0.00 |
      | 50.01    | 0.00 |

  Scenario Outline: A discount code can take the subtotal under 50.00
    * the customer checks out as a guest
    * the items in the cart cost <price> before discount codes
    * a discount code takes <discount> off the items
    * the parcel weighs "2" kg
    * the order ships by "standard" to "a mainland street address"
    * the shipping cost is <cost>

    Examples: discounted_carts
      | price | discount | cost |
      | 60.00 | 10.00    | 0.00 |
      | 60.00 | 10.01    | 5.00 |
      | 55.00 | 5.00     | 0.00 |

  Scenario Outline: Weight over 20 kg pays 0.50 for each started kilogram
    * a guest orders "30.00" of items weighing <weight> kg
    * the order ships by "standard" to "a mainland street address"
    * the shipping cost is <cost>

    Examples: weights
      | weight | cost  |
      | 20.0   | 5.00  |
      | 20.1   | 5.50  |
      | 21.0   | 5.50  |
      | 21.1   | 6.00  |
      | 29.9   | 10.00 |

  Scenario Outline: Free shipping still pays for the weight over 20 kg
    * a guest orders "80.00" of items weighing <weight> kg
    * the order ships by "standard" to "a mainland street address"
    * the shipping cost is <cost>

    Examples: heavy_free_orders
      | weight | cost |
      | 20.0   | 0.00 |
      | 20.1   | 0.50 |
      | 25.0   | 2.50 |

  Scenario Outline: Express costs 12.00 at any subtotal
    * a guest orders <subtotal> of items weighing "3" kg
    * the order ships by "express" to "a mainland street address"
    * the shipping cost is <cost>

    Examples: express_subtotals
      | subtotal | cost  |
      | 10.00    | 12.00 |
      | 50.00    | 12.00 |
      | 500.00   | 12.00 |

  Scenario Outline: Express takes parcels up to 30 kg
    * a guest orders "40.00" of items weighing <weight> kg
    * the delivery address is "a mainland street address"
    * the checkout shows express shipping as <express>

    Examples: express_weights
      | weight | express |
      | 30.0   | offered |
      | 30.1   | refused |

  Scenario: Express does not deliver to a PO box
    * a guest orders "40.00" of items weighing "2" kg
    * the delivery address is "PO Box 118, Lima 15001"
    * the checkout offers only "standard" shipping

  Scenario: A remote area pays 8.00 more on standard shipping
    * a guest orders "20.00" of items weighing "2" kg
    * the order ships by "standard" to "an address in a remote area"
    * the shipping cost is "13.00"

  Scenario: A remote area pays 8.00 more on express shipping
    * a guest orders "20.00" of items weighing "2" kg
    * the order ships by "express" to "an address in a remote area"
    * the shipping cost is "20.00"

  Scenario Outline: An order to a remote area never ships for free
    * a guest orders <subtotal> of items weighing "2" kg
    * the order ships by "standard" to "an address in a remote area"
    * the shipping cost is <cost>

    Examples: remote_subtotals
      | subtotal | cost  |
      | 49.99    | 13.00 |
      | 50.00    | 13.00 |
      | 200.00   | 13.00 |

  Scenario Outline: A member ships standard for free at any subtotal
    * a member orders <subtotal> of items weighing "2" kg
    * the order ships by "standard" to "a mainland street address"
    * the shipping cost is <cost>

    Examples: member_subtotals
      | subtotal | cost |
      | 0.01     | 0.00 |
      | 49.99    | 0.00 |

  Scenario Outline: A member still pays for weight and for a remote area
    * a member orders "30.00" of items weighing <weight> kg
    * the order ships by "standard" to <address>
    * the shipping cost is <cost>

    Examples: member_surcharges
      | weight | address                     | cost |
      | 22.0   | a mainland street address   | 1.00 |
      | 2.0    | an address in a remote area | 8.00 |
      | 22.0   | an address in a remote area | 9.00 |

  Scenario: A member pays full price for express
    * a member orders "30.00" of items weighing "2" kg
    * the order ships by "express" to "a mainland street address"
    * the shipping cost is "12.00"

  Scenario Outline: An item longer than 120 cm sends the whole order by freight
    * a guest orders "90.00" of items weighing "12" kg
    * the longest item in the order measures <length>
    * the order goes by <service>
    * the shipping cost is <cost>

    Examples: item_lengths
      | length | service  | cost  |
      | 120 cm | standard | 0.00  |
      | 121 cm | freight  | 40.00 |

  Scenario Outline: Freight is a flat 40.00 whatever the weight
    * a guest orders "300.00" of items weighing <weight> kg
    * the longest item in the order measures "180 cm"
    * the shipping cost is <cost>

    Examples: freight_weights
      | weight | cost  |
      | 15.0   | 40.00 |
      | 45.0   | 40.00 |

  Scenario: An order of only gift cards is sent by email for free
    * a guest orders "25.00" of gift cards only
    * the gift cards are sent to "the buyer's email address"
    * the shipping cost is "0.00"

  Scenario: A gift card counts toward the free shipping subtotal
    * a guest orders "30.00" of items weighing "2" kg
    * the cart also holds a gift card worth "20.00"
    * the order ships by "standard" to "a mainland street address"
    * the shipping cost is "0.00"

  Scenario Outline: An order placed by 14:00 leaves the same working day
    * the order is placed on <day> at <time>
    * the order leaves the warehouse on <leaves>

    Examples: cutoff_times
      | day     | time  | leaves    |
      | Tuesday | 13:59 | Tuesday   |
      | Tuesday | 14:00 | Tuesday   |
      | Tuesday | 14:01 | Wednesday |

  Scenario Outline: An order placed after 14:00 on Friday leaves on Monday
    * the order is placed on <day> at <time>
    * the order leaves the warehouse on <leaves>

    Examples: weekend_orders
      | day      | time  | leaves |
      | Friday   | 14:01 | Monday |
      | Saturday | 09:00 | Monday |
      | Sunday   | 23:59 | Monday |

  Scenario: A public holiday is not a working day
    * "Wednesday" is a public holiday
    * the order is placed on "Tuesday" at "15:00"
    * the order leaves the warehouse on "Thursday"
