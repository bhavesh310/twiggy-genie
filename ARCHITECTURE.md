# Architecture
```mermaid
flowchart LR
  W[React web app] -->|cookie| API[Express API]
  W -->|SSE chat| G[Genie agent]
  G -->|MCP client, user token| M["/mcp"]
  X[External AI assistant] -->|bearer token| M
  G --> L[Gemini]
  API --> S[Shared services]
  M --> S
  S --> DB[(MongoDB Atlas)]
```
One Node service serves the website, REST API, agent and MCP endpoint. REST and MCP call the same services, so rules exist once.

## Data
users, restaurants, dishes, carts (one per user, one restaurant), orders, confirmations (TTL).

## Why the confirmation id lives in code
A prompt can be ignored or injected. `preview_order` creates a random, 5-minute, single-use id bound to the user, cart hash, address and total. `place_order` revalidates everything and consumes it inside a transaction.

In Genie the model is not given `place_order`. Code places the order only when a preview is pending and the next message is an explicit yes, and asks twice above ₹2,000. External MCP clients are responsible for asking their user before calling `place_order`; above ₹2,000 they must also send `additionalApproval: true`.

## Guardrails
- Diet and allergen checks run on menu listing, add to cart, preview and placement. Unknown allergen data is treated as unsafe.
- Genie strips restaurant descriptions from tool results before the model sees them.
- Every query is scoped to the authenticated user.

## Ask or act
The system prompt tells the model to ask one short question when a request is ambiguous ("something nice"), otherwise to act. This is model behaviour, measured by the evals, not enforced in code.

## Order lifecycle
A simulator advances PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED by elapsed time when the order is read. Cancel is allowed in PLACED and ACCEPTED.
