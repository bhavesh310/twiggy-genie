# Twiggy Genie
Order food from any AI assistant over MCP, or from the built-in Genie chat.

- **Live:** https://twiggy-genie-3x1d.onrender.com (free tier: first visit after idle takes about a minute)
- **MCP endpoint:** `https://twiggy-genie-3x1d.onrender.com/mcp` (Streamable HTTP, bearer token)

## Test login
- Email: `bhaveshdemo24@gmail.com`
- Password: `Bhavesh@24`

## Get a test token
```bash
curl -X POST https://twiggy-genie-3x1d.onrender.com/api/eval/token -H "Content-Type: application/json" \
  -d '{"profile":{"diet":"veg","allergens":["peanut"],"city":"Pune","budget":500}}'
```
Each call creates a fresh user (with a placeholder address) and returns `{"token":"..."}`.
Test with `npx @modelcontextprotocol/inspector`: choose Streamable HTTP, enter the MCP URL, add the token as bearer.

Tools: search_restaurants, get_menu, add_to_cart, view_cart, preview_order, place_order, track_order, cancel_order.

## Run locally (Node 22+, MongoDB Atlas)
```bash
cd backend && npm install && cp .env.example .env   # MONGODB_URI, JWT_SECRET (32+ chars), GEMINI_API_KEY
npm run import -- dataset/restaurants.json dataset/dishes.json
npm run dev
cd ../frontend && npm install && cp .env.example .env && npm run dev
```

## Feature status
| Requirement | Status |
|---|---|
| M1 Auth and profile | Done |
| M2 Commerce API | Done; delivery time is approximate |
| M3 MCP server | Done: 8 tools with input and output schemas, per-user auth |
| M4 Genie agent | Partial: chat cannot remove or swap cart items (use the cart panel) |
| M5 Guardrails | Done for the saved profile |
| M6 Evals | Done: 25 intents |
| G1 Streaming and tool trace | Done |
| G2 Preference memory, G3 Live tracking in chat | Not built |
| Bonus features | Not built |

## Evals
With the backend running: `cd backend && npm run eval` (25 intents). Full table: [backend/eval/RESULTS.md](backend/eval/RESULTS.md).

| Metric | Result |
|---|---|
| Task success | 23/25 (baseline 19/25) |
| Constraint violations | 0 |
| Average tool calls | 3.9 |
| Average latency | 16.8 s |
| Tokens (input / output) | 185,520 / 2,649 |
| Cost | Not calculated; token counts above |

Success is checked by rules, not by a human judge. Remaining failures: #5 (no preview for the large order) and #6 (no menu lookup).

## Known limitations
- Chat memory and pending confirmations in Genie are in memory and reset on restart.
- Delivery time uses the city's restaurant centre because addresses are not geocoded.
- Genie sends the model the top 8 search results, so it can miss matches.
- Genie enforces the saved profile; an allergy typed only in chat is not enforced in code.
- `open_hours` is not enforced; `is_open` is.
- No password reset.

## AI usage log
- Claude (Anthropic) generated most of the backend, frontend, MCP server, Genie agent, eval script and documentation from my prompts, and helped debug setup and deployment.
- I set up MongoDB Atlas, imported the dataset, applied the code, ran the evals and deployed on Render.
- Genie uses Google Gemini at runtime.

See [ARCHITECTURE.md](ARCHITECTURE.md).