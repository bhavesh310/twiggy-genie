# Architecture
```mermaid
flowchart LR
  W[React web app] -->|cookie| API[Express API]
  W -->|streaming chat| G[Genie agent]
  G -->|MCP client, user token| M["/mcp"]
  X[External AI assistant] -->|bearer token| M
  G --> L[Gemini]
  API --> S[Shared services]
  M --> S
  S --> DB[(MongoDB Atlas)]
```
One Node service serves the website, REST API, agent and MCP endpoint. REST and MCP call the same services, so ordering rules exist once.

## Data model
| Collection | Main fields |
|---|---|
| users | email, passwordHash, address, city, diet, allergens, defaultBudget |
| restaurants | name, city, cuisine, rating, isOpen, lat, lng |
| dishes | restaurantId, name, vegType, jainFriendly, spiceLevel, allergens, price, prepMinutes |
| carts | userId (unique), restaurantId, items (dishId, quantity, itemPrice) |
| orders | userId, restaurantId, items, total, deliveryAddress, status |
| confirmations | confirmationId, userId, cartHash, orderTotal, expiresAt, usedAt |

## Why the confirmation id lives in code
A prompt can be ignored or injected. `preview_order` creates a random, 5-minute, single-use id bound to the user, cart hash, address and total. `place_order` revalidates everything and consumes the id inside a transaction.

In Genie the model is not given `place_order`. Code places the order only when a preview is pending and the next message is an explicit yes, and asks twice above ₹2,000. External MCP clients are responsible for asking their user before calling `place_order`; above ₹2,000 they must also send `additionalApproval: true`.

## Guardrails
- Diet and allergen checks run on menu listing, add to cart, preview and placement. Unknown allergen data is treated as unsafe.
- Genie strips restaurant descriptions from tool results before the model sees them.
- Every cart and order query is scoped to the authenticated user.

## Ask or act
The system prompt tells the model to search and read a menu before replying to a food request, and to ask one short question only when there is nothing to search for ("something nice"). This is model behaviour, measured by the evals, not enforced in code. Adding this rule moved the eval result from 19/25 to 23/25.

## Order lifecycle
A simulator advances PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED by elapsed time when the order is read. Cancel is allowed in PLACED and ACCEPTED.

## Trade-offs
- One service for web, API and MCP: one URL and simple cookies, but they scale together.
- Chat memory in process: simple, but lost on restart.
- Top 8 search results sent to the model: faster, but can miss matches.
- Order simulator advances on read: no job queue, but no push updates.
- Delivery time from the city's restaurant centre: no geocoding, so approximate.