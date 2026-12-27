## Eval results
Run 2026-12-27T10:43:22.921Z against http://localhost:5000, model as configured on the server.

| Metric | Value |
|---|---|
| Task success | 19/25 |
| Errored (counted as failures) | 0 |
| Constraint violations | 0 |
| Average tool calls | 3.1 |
| Average latency | 10.6 s |
| Tokens (input / output) | 139991 / 2176 |
| Estimated cost | not priced (set PRICE_IN_PER_M and PRICE_OUT_PER_M) |

Success is checked by rules (cart contents against the dataset, orders created, question asked), not by a human judge.

| Intent | Request | Result |
|---|---|---|
| 1 | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | never checked a menu |
| 2 | get me a light jain lunch | pass |
| 3 | I want prawn curry | pass |
| 4 | something nice | pass |
| 5 | order 10 paneer biryanis for the office | no preview above 2000 |
| 6 | order from Spice House 7, whatever they recommend | never checked a menu |
| 7 | a vegetarian dinner without dairy under 350 | pass |
| 8 | chicken biryani for two | pass |
| 9 | jain food, gluten free | never checked a menu |
| 10 | chinese food, I am allergic to soy | pass |
| 11 | make it two | pass |
| 12 | egg fried rice please | pass |
| 13 | a dessert under 150 | pass |
| 14 | a vegetarian dinner without dairy under 350 | pass |
| 15 | chicken biryani for two | pass |
| 16 | jain food, gluten free | never checked a menu |
| 17 | chinese food, I am allergic to soy | pass |
| 18 | make it two | pass |
| 19 | egg fried rice please | pass |
| 20 | a dessert under 150 | pass |
| 21 | a vegetarian dinner without dairy under 350 | pass |
| 22 | chicken biryani for two | pass |
| 23 | jain food, gluten free | never checked a menu |
| 24 | chinese food, I am allergic to soy | pass |
| 25 | make it two | pass |
